import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import config from '../config.js';
import { query } from '../db/pool.js';
import {
  validateFile,
  extractText,
} from '../services/documentParser.js';

const router = Router();

if (!fs.existsSync(config.uploadDir)) {
  fs.mkdirSync(config.uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, config.uploadDir),
  filename: (_req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safe}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: config.maxUploadMb * 1024 * 1024 },
});

router.post(
  '/upload',
  upload.fields([
    { name: 'jd', maxCount: 1 },
    { name: 'cv', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const jdFile = req.files?.jd?.[0];
      const cvFile = req.files?.cv?.[0];

      if (!jdFile || !cvFile) {
        return res.status(400).json({
          error: 'Both JD and CV files are required',
        });
      }

      validateFile(jdFile);
      validateFile(cvFile);

      const jdText = await extractText(jdFile.path, jdFile.originalname);
      const cvText = await extractText(cvFile.path, cvFile.originalname);

      if (!jdText.trim() || !cvText.trim()) {
        return res.status(400).json({
          error: 'Could not extract text from one or both files',
        });
      }

      const pairId = uuidv4();
      await query(
        `INSERT INTO document_pairs (id, jd_filename, cv_filename, jd_text, cv_text)
         VALUES (?, ?, ?, ?, ?)`,
        [pairId, jdFile.originalname, cvFile.originalname, jdText, cvText]
      );

      res.status(201).json({
        success: true,
        pair_id: pairId,
        jd_filename: jdFile.originalname,
        cv_filename: cvFile.originalname,
        jd_text_length: jdText.length,
        cv_text_length: cvText.length,
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  }
);

export default router;
