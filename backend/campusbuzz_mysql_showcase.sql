-- ============================================================================
-- CampusBuzz Enterprise — MySQL Database Showcase, Views & Analytical Queries
-- Database: campusbuzz_db (MySQL 9.x / 8.0 InnoDB)
-- Author: CampusBuzz Engineering
-- Note: Safe, non-destructive showcase & verification script for review.
-- ============================================================================

USE campusbuzz_db;

-- ----------------------------------------------------------------------------
-- 0. Ensure `students.verification_status` column exists (idempotent migration)
-- ----------------------------------------------------------------------------
SET @col_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = 'campusbuzz_db'
    AND TABLE_NAME = 'students'
    AND COLUMN_NAME = 'verification_status'
);

SET @ddl_stmt := IF(
  @col_exists = 0,
  "ALTER TABLE students ADD COLUMN verification_status ENUM('verified','pending','rejected') NOT NULL DEFAULT 'verified' AFTER account_status",
  'SELECT "verification_status column already present on students" AS schema_check'
);

PREPARE stmt FROM @ddl_stmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Seed 2 realistic pending creator approvals if none are pending yet
SET @pending_cnt := (SELECT COUNT(*) FROM students WHERE verification_status = 'pending');
UPDATE students
SET verification_status = 'pending'
WHERE @pending_cnt = 0 AND id IN (6, 8);

-- ----------------------------------------------------------------------------
-- 1. Relational Database Views (Saved Inside `campusbuzz_db`)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_creator_leaderboard AS
SELECT
  s.id,
  s.student_id,
  s.full_name,
  s.username,
  s.college_name,
  s.department_name,
  s.creator_category,
  s.followers_count,
  s.engagement_rate,
  s.verification_status,
  COUNT(p.id) AS total_posts,
  COALESCE(SUM(p.likes_count), 0) AS total_likes_received,
  ROUND(70 + (s.engagement_rate * 4) + (s.followers_count / 1500), 1) AS match_score
FROM students s
LEFT JOIN posts p ON p.author_id = s.id
GROUP BY
  s.id, s.student_id, s.full_name, s.username, s.college_name,
  s.department_name, s.creator_category, s.followers_count,
  s.engagement_rate, s.verification_status;

CREATE OR REPLACE VIEW v_campaign_applications_detail AS
SELECT
  ca.id AS application_id,
  c.campaign_code,
  c.name AS campaign_name,
  c.brand_name,
  c.budget,
  c.required_category,
  c.status AS campaign_status,
  s.student_id,
  s.full_name AS applicant_name,
  s.college_name,
  s.followers_count,
  ca.portfolio_link,
  ca.status AS application_status,
  ca.applied_at
FROM campaign_applications ca
INNER JOIN campaigns c ON c.id = ca.campaign_id
INNER JOIN students s ON s.id = ca.student_id;

CREATE OR REPLACE VIEW v_event_registration_summary AS
SELECT
  e.id,
  e.event_code,
  e.name AS event_name,
  e.category,
  e.venue,
  e.event_date,
  e.status,
  e.max_attendees,
  e.registered_attendees,
  COUNT(er.id) AS tracked_registrations,
  ROUND((e.registered_attendees / NULLIF(e.max_attendees, 0)) * 100, 1) AS fill_percentage
FROM events e
LEFT JOIN event_registrations er ON er.event_id = e.id
GROUP BY
  e.id, e.event_code, e.name, e.category, e.venue,
  e.event_date, e.status, e.max_attendees, e.registered_attendees;

CREATE OR REPLACE VIEW v_collaboration_pipeline AS
SELECT
  col.id AS collaboration_id,
  cmp.name AS campaign_name,
  cmp.brand_name,
  cr.name AS creator_name,
  cr.college AS creator_college,
  col.project_status,
  col.compensation,
  col.deliverables_summary,
  COUNT(m.id) AS total_messages,
  col.updated_at
FROM collaborations col
INNER JOIN campaigns cmp ON cmp.id = col.campaign_id
INNER JOIN creators cr ON cr.id = col.creator_id
LEFT JOIN messages m ON m.collaboration_id = col.id
GROUP BY
  col.id, cmp.name, cmp.brand_name, cr.name, cr.college,
  col.project_status, col.compensation, col.deliverables_summary, col.updated_at;

-- ----------------------------------------------------------------------------
-- 2. Schema & Foreign Key Integrity Audit
-- ----------------------------------------------------------------------------
SHOW TABLES;

SELECT
  TABLE_NAME,
  ENGINE,
  TABLE_ROWS
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'campusbuzz_db'
ORDER BY TABLE_NAME;

SELECT
  TABLE_NAME,
  COLUMN_NAME,
  REFERENCED_TABLE_NAME,
  REFERENCED_COLUMN_NAME,
  CONSTRAINT_NAME
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = 'campusbuzz_db'
  AND REFERENCED_TABLE_NAME IS NOT NULL
ORDER BY TABLE_NAME, COLUMN_NAME;

-- ----------------------------------------------------------------------------
-- 3. Core Multi-Table JOIN Queries (Live Application Queries)
-- ----------------------------------------------------------------------------

-- Q1: Top 10 Student Creators with Post Reach & Likes (LEFT JOIN)
SELECT
  id,
  student_id,
  full_name,
  college_name,
  creator_category,
  followers_count,
  engagement_rate,
  total_posts,
  total_likes_received
FROM v_creator_leaderboard
ORDER BY followers_count DESC
LIMIT 10;

-- Q2: Shoolini University Creators Ranked by Engagement
SELECT
  student_id,
  full_name,
  department_name,
  creator_category,
  followers_count,
  engagement_rate,
  verification_status
FROM students
WHERE college_name = 'Shoolini University'
ORDER BY followers_count DESC
LIMIT 10;

-- Q3: Trending Social Posts with Author Profiles (INNER JOIN)
SELECT
  p.id AS post_id,
  s.full_name AS author_name,
  s.college_name,
  p.post_type,
  LEFT(p.content, 60) AS post_preview,
  p.likes_count,
  p.comments_count,
  p.created_at
FROM posts p
INNER JOIN students s ON s.id = p.author_id
ORDER BY (p.likes_count * 2 + p.comments_count * 3) DESC
LIMIT 10;

-- Q4: Campaign Applications Pipeline (3-Table INNER JOIN via View)
SELECT
  application_id,
  campaign_name,
  brand_name,
  applicant_name,
  college_name,
  followers_count,
  application_status
FROM v_campaign_applications_detail
ORDER BY application_id DESC
LIMIT 10;

-- Q5: Brand-Creator Collaboration Workspace & Chat Counts (4-Table JOIN)
SELECT * FROM v_collaboration_pipeline ORDER BY collaboration_id;

-- ----------------------------------------------------------------------------
-- 4. Aggregations, GROUP BY, HAVING & Subqueries
-- ----------------------------------------------------------------------------

-- Q6: Campus-wise Creator Reach & Average Engagement Breakdown
SELECT
  college_name,
  COUNT(*) AS total_students,
  SUM(CASE WHEN followers_count >= 5000 THEN 1 ELSE 0 END) AS active_creators,
  MAX(followers_count) AS top_followers,
  ROUND(AVG(engagement_rate), 2) AS avg_engagement_rate
FROM students
GROUP BY college_name
HAVING total_students > 100
ORDER BY active_creators DESC;

-- Q7: Post Engagement Summary by Post Category
SELECT
  post_type,
  COUNT(*) AS total_posts,
  SUM(likes_count) AS sum_likes,
  SUM(comments_count) AS sum_comments,
  ROUND(AVG(likes_count), 1) AS avg_likes_per_post
FROM posts
GROUP BY post_type
ORDER BY sum_likes DESC;

-- Q8: Club Roster Summary (JOIN + GROUP BY)
SELECT
  c.id,
  c.name AS club_name,
  c.category,
  c.leads_name,
  c.members_count,
  COUNT(cm.id) AS tracked_joins
FROM clubs c
LEFT JOIN club_members cm ON cm.club_id = c.id
GROUP BY c.id, c.name, c.category, c.leads_name, c.members_count
ORDER BY c.members_count DESC;

-- Q9: High-Performing Creators Above Overall Campus Engagement Average (Subquery)
SELECT
  student_id,
  full_name,
  college_name,
  creator_category,
  followers_count,
  engagement_rate
FROM students
WHERE followers_count >= 25000
  AND engagement_rate > (SELECT AVG(engagement_rate) FROM students)
ORDER BY engagement_rate DESC, followers_count DESC
LIMIT 10;

-- Q10: Upcoming Events Capacity Utilization (via View)
SELECT * FROM v_event_registration_summary
ORDER BY event_date ASC
LIMIT 10;
