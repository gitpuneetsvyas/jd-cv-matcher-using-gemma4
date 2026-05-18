CREATE TABLE IF NOT EXISTS document_pairs (
  id CHAR(36) PRIMARY KEY,
  jd_filename VARCHAR(255) NOT NULL,
  cv_filename VARCHAR(255) NOT NULL,
  jd_text MEDIUMTEXT NOT NULL,
  cv_text MEDIUMTEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS match_results (
  id CHAR(36) PRIMARY KEY,
  pair_id CHAR(36) NOT NULL,
  overall_score INT NOT NULL,
  skills_score INT,
  experience_score INT,
  education_score INT,
  strengths JSON,
  gaps JSON,
  summary TEXT,
  model_used VARCHAR(64),
  raw_response MEDIUMTEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pair_id) REFERENCES document_pairs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS interview_sessions (
  id CHAR(36) PRIMARY KEY,
  pair_id CHAR(36) NOT NULL,
  match_result_id CHAR(36) NOT NULL,
  status ENUM('active','ended','expired') DEFAULT 'active',
  model_used VARCHAR(64),
  duration_minutes INT NOT NULL,
  started_at TIMESTAMP NOT NULL,
  ends_at TIMESTAMP NOT NULL,
  ended_at TIMESTAMP NULL,
  FOREIGN KEY (pair_id) REFERENCES document_pairs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS interview_messages (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  session_id CHAR(36) NOT NULL,
  role ENUM('system','user','assistant') NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (session_id) REFERENCES interview_sessions(id) ON DELETE CASCADE
);
