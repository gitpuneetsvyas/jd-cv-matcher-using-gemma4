import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  mysql: {
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: parseInt(process.env.MYSQL_PORT || '3307', 10),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || 'root',
    database: process.env.MYSQL_DATABASE || 'jd_cv_interview',
  },
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
  ollamaModel: process.env.OLLAMA_MODEL || 'gemma4:26b',
  temperature: parseFloat(process.env.TEMPERATURE || '0.1'),
  matchThreshold: parseInt(process.env.MATCH_THRESHOLD || '70', 10),
  interviewDurationMinutes: parseInt(process.env.INTERVIEW_DURATION_MINUTES || '5', 10),
  maxUploadMb: parseInt(process.env.MAX_UPLOAD_MB || '10', 10),
  uploadDir: process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads'),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  modelTimeout: 60,
  chatTimeout: 45,
  codeReviewTimeout: 90,
};

export default config;
