const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { getMysqlPool, getMysqlVersion, isMysqlConnected } = require('../config/db');

function createMysqlRouter({ JWT_SECRET, mapStudentToCreatorDto, initialData }) {
  const router = express.Router();
  const dbName = () => process.env.MYSQL_DATABASE || 'campusbuzz_db';

  async function query(sql, params = []) {
    const [rows] = await getMysqlPool().query(sql, params);
    return rows;
  }

  async function queryOne(sql, params = []) {
    const rows = await query(sql, params);
    return rows[0] || null;
  }

  async function recordActivity(userName, action, target, type = 'system') {
    try {
      await query(
        'INSERT INTO activity_log (user_name, action, target, type) VALUES (?, ?, ?, ?)',
        [String(userName || 'Campus Creator').slice(0, 250), action, String(target || '').slice(0, 250), type]
      );
    } catch {
      // Non-critical telemetry write should never block user action
    }
  }

  function signStudentToken(student) {
    return jwt.sign(
      {
        id: student.id,
        student_id: student.student_id,
        name: student.full_name,
        email: student.email,
        role: student.role
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
  }

  // Health & DB Status
  router.get('/health', (req, res) => {
    res.json({
      status: 'online',
      appName: 'CampusBuzz Enterprise API',
      version: '2.1.0',
      dbMode: 'mysql',
      mysqlConnected: isMysqlConnected(),
      mongoConnected: false,
      database: dbName(),
      mysqlVersion: getMysqlVersion(),
      timestamp: new Date().toISOString()
    });
  });

  router.get('/db-status', async (req, res) => {
    try {
      const [sRow, pRow, cRow, eRow, clRow] = await Promise.all([
        queryOne('SELECT COUNT(*) AS cnt FROM students'),
        queryOne('SELECT COUNT(*) AS cnt FROM posts'),
        queryOne('SELECT COUNT(*) AS cnt FROM campaigns'),
        queryOne('SELECT COUNT(*) AS cnt FROM events'),
        queryOne('SELECT COUNT(*) AS cnt FROM clubs')
      ]);
      res.json({
        mode: 'mysql',
        active: isMysqlConnected(),
        database: dbName(),
        version: getMysqlVersion(),
        host: `${process.env.MYSQL_HOST || '127.0.0.1'}:${process.env.MYSQL_PORT || 3306}`,
        totalStudents: sRow?.cnt || 0,
        totalPosts: pRow?.cnt || 0,
        totalCampaigns: cRow?.cnt || 0,
        totalEvents: eRow?.cnt || 0,
        totalClubs: clRow?.cnt || 0
      });
    } catch (err) {
      res.status(500).json({ mode: 'mysql', active: false, error: err.message });
    }
  });

  // Universal Search across Students, Creators, Posts, Events, Campaigns, Clubs
  router.get('/search', async (req, res) => {
    const q = req.query.q ? req.query.q.trim() : '';
    if (!q) return res.json({ success: true, results: [] });

    const like = `%${q}%`;
    try {
      const [students, creators, posts, events, campaigns, clubs] = await Promise.all([
        query(
          `SELECT id, full_name, college_name, department_name, profile_photo
           FROM students
           WHERE full_name LIKE ? OR username LIKE ? OR student_id LIKE ? OR college_name LIKE ?
           ORDER BY followers_count DESC LIMIT 5`,
          [like, like, like, like]
        ),
        query(
          `SELECT id, full_name, creator_category, followers_count, profile_photo
           FROM students
           WHERE followers_count >= 5000 AND (full_name LIKE ? OR creator_category LIKE ?)
           ORDER BY followers_count DESC LIMIT 5`,
          [like, like]
        ),
        query(
          `SELECT id, content, hashtags, media_url
           FROM posts
           WHERE content LIKE ? OR hashtags LIKE ?
           ORDER BY likes_count DESC LIMIT 4`,
          [like, like]
        ),
        query(
          `SELECT id, name, event_date, venue, banner_image
           FROM events
           WHERE name LIKE ? OR category LIKE ? OR venue LIKE ?
           ORDER BY event_date ASC LIMIT 4`,
          [like, like, like]
        ),
        query(
          `SELECT id, name, brand_name, budget, image_url
           FROM campaigns
           WHERE name LIKE ? OR brand_name LIKE ? OR required_category LIKE ?
           ORDER BY id ASC LIMIT 4`,
          [like, like, like]
        ),
        query(
          `SELECT id, name, category, banner_url
           FROM clubs
           WHERE name LIKE ? OR category LIKE ?
           ORDER BY members_count DESC LIMIT 4`,
          [like, like]
        )
      ]);

      res.json({
        success: true,
        results: {
          students: students.map((s) => ({
            id: s.id,
            title: s.full_name,
            subtitle: `${s.college_name} • ${s.department_name}`,
            image: s.profile_photo,
            type: 'student'
          })),
          creators: creators.map((s) => ({
            id: s.id,
            title: s.full_name,
            subtitle: `${s.creator_category} • ${s.followers_count} followers`,
            image: s.profile_photo,
            type: 'creator'
          })),
          posts: posts.map((p) => ({
            id: p.id,
            title: p.content,
            subtitle: p.hashtags,
            image: p.media_url,
            type: 'post'
          })),
          events: events.map((e) => ({
            id: e.id,
            title: e.name,
            subtitle: `${e.event_date} • ${e.venue}`,
            image: e.banner_image,
            type: 'event'
          })),
          campaigns: campaigns.map((c) => ({
            id: c.id,
            title: c.name,
            subtitle: `${c.brand_name} • ₹${c.budget}`,
            image: c.image_url,
            type: 'campaign'
          })),
          clubs: clubs.map((c) => ({
            id: c.id,
            title: c.name,
            subtitle: c.category,
            image: c.banner_url,
            type: 'club'
          }))
        }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Clubs
  router.get('/clubs', async (req, res) => {
    const studentId = parseInt(req.query.student_id || '1', 10);
    try {
      const data = await query(
        `SELECT c.*, CASE WHEN cm.id IS NOT NULL THEN 1 ELSE 0 END AS is_member
         FROM clubs c
         LEFT JOIN club_members cm ON cm.club_id = c.id AND cm.student_id = ?
         ORDER BY c.members_count DESC`,
        [studentId]
      );
      res.json({ success: true, count: data.length, data });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/clubs/:id/join', async (req, res) => {
    const clubId = parseInt(req.params.id, 10);
    const studentId = parseInt(req.body.student_id || '1', 10);
    try {
      const existing = await queryOne(
        'SELECT id FROM club_members WHERE club_id = ? AND student_id = ? LIMIT 1',
        [clubId, studentId]
      );
      if (!existing) {
        await query('INSERT INTO club_members (club_id, student_id) VALUES (?, ?)', [clubId, studentId]);
        await query('UPDATE clubs SET members_count = members_count + 1 WHERE id = ?', [clubId]);
        const [clubRow, stuRow] = await Promise.all([
          queryOne('SELECT name FROM clubs WHERE id = ?', [clubId]),
          queryOne('SELECT full_name FROM students WHERE id = ?', [studentId])
        ]);
        await recordActivity(stuRow?.full_name || 'Student', 'joined campus club', clubRow?.name || `Club #${clubId}`, 'club');
      }
      res.json({ success: true, message: 'Joined club successfully!' });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/clubs/:id/leave', async (req, res) => {
    const clubId = parseInt(req.params.id, 10);
    const studentId = parseInt(req.body.student_id || '1', 10);
    try {
      const result = await query('DELETE FROM club_members WHERE club_id = ? AND student_id = ?', [
        clubId,
        studentId
      ]);
      if (result.affectedRows > 0) {
        await query('UPDATE clubs SET members_count = GREATEST(members_count - 1, 0) WHERE id = ?', [clubId]);
      }
      res.json({ success: true, message: 'Left club' });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Match Score & Suggestions
  router.get('/match-score', async (req, res) => {
    try {
      const [suggestions, aggRow] = await Promise.all([
        query(
          `SELECT id, student_id, full_name, username, profile_photo, college_name,
                  creator_category, followers_count, engagement_rate,
                  ROUND(70 + (engagement_rate * 4) + (followers_count / 1500)) AS match_score
           FROM students
           WHERE followers_count >= 10000
           ORDER BY match_score DESC
           LIMIT 6`
        ),
        queryOne(
          `SELECT ROUND(AVG(engagement_rate), 2) AS avg_eng,
                  ROUND(AVG(followers_count)) AS avg_followers,
                  COUNT(*) AS qualified_count
           FROM students WHERE followers_count >= 10000`
        )
      ]);
      const avgEng = aggRow?.avg_eng || '4.92';
      const avgFollowers = Number(aggRow?.avg_followers || 18400).toLocaleString();
      res.json({
        success: true,
        matchScore: suggestions[0]?.match_score ? Math.min(99, Number(suggestions[0].match_score)) : 92,
        maxScore: 100,
        factors: [
          { label: 'High Engagement', value: `${avgEng}% avg across ${aggRow?.qualified_count || 0} top creators` },
          { label: 'Relevant Category', value: 'Lifestyle, Media & Tech' },
          { label: 'Strong Follower Base', value: `${avgFollowers}+ avg collegiate reach` }
        ],
        suggestions
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Dashboard Stats
  router.get('/dashboard/stats', async (req, res) => {
    const defaultTopCreator = {
      id: 5,
      student_id: 'CB-2026-00005',
      full_name: 'Shivani Negi',
      username: 'shivani.negi',
      profile_photo:
        'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=500&q=80',
      college_name: 'Shoolini University',
      creator_category: 'Lifestyle',
      followers_count: 184500,
      engagement_rate: '5.70',
      reach_display: '220K Reach',
      ranking_display: '#1 on Campus'
    };

    try {
      const [
        countsRow,
        engRow,
        topCreatorRow,
        trendingCreators,
        trendingPosts,
        activeCampaigns,
        upcomingEvents
      ] = await Promise.all([
        queryOne(
          `SELECT
             (SELECT COUNT(*) FROM students) AS totalStudents,
             (SELECT COUNT(*) FROM students WHERE followers_count >= 5000) AS totalCreators,
             (SELECT COUNT(*) FROM posts) AS totalPosts,
             (SELECT COUNT(*) FROM campaigns WHERE status = 'active') AS activeCampaigns,
             (SELECT COUNT(*) FROM events WHERE event_date >= '2026-12-11') AS upcomingEvents`
        ),
        queryOne('SELECT COALESCE(SUM(likes_count + comments_count), 0) AS total FROM posts'),
        queryOne(
          `SELECT id, student_id, full_name, username, profile_photo, college_name,
                  creator_category, followers_count, engagement_rate, verification_status
           FROM students
           WHERE student_id = 'CB-2026-00005' OR full_name LIKE '%Shivani Negi%'
           LIMIT 1`
        ),
        query(
          `SELECT id, student_id, full_name, email, username, profile_photo, college_name,
                  department_name, course, semester, year, bio, instagram, youtube, linkedin,
                  creator_category, followers_count, engagement_rate, account_status,
                  verification_status, is_creator, role, created_at
           FROM students
           WHERE followers_count >= 5000
           ORDER BY followers_count DESC
           LIMIT 10`
        ),
        query(
          `SELECT p.id, p.content, p.media_url, p.post_type, p.hashtags, p.likes_count,
                  p.comments_count, p.shares_count, p.created_at, p.author_id,
                  COALESCE(s.full_name, 'Campus Creator') AS author_name,
                  COALESCE(s.username, 'creator') AS author_username,
                  COALESCE(s.profile_photo, '') AS author_avatar,
                  COALESCE(s.college_name, 'Shoolini University') AS author_college
           FROM posts p
           LEFT JOIN students s ON s.id = p.author_id
           WHERE p.content LIKE '%Campus Fest vibes%'
              OR p.content LIKE '%Nature hits different%'
              OR p.content LIKE '%Campus life at Shoolini%'
              OR p.likes_count > 500
           ORDER BY p.likes_count DESC
           LIMIT 4`
        ),
        query('SELECT * FROM campaigns ORDER BY id ASC LIMIT 15'),
        query("SELECT * FROM events WHERE event_date >= '2026-12-11' ORDER BY event_date ASC LIMIT 20")
      ]);

      const engTotal = Number(engRow?.total || 1413635);
      res.json({
        success: true,
        stats: {
          totalStudents: Number(countsRow?.totalStudents || 0),
          totalCreators: Number(countsRow?.totalCreators || 0),
          totalPosts: Number(countsRow?.totalPosts || 0),
          activeCampaigns: Number(countsRow?.activeCampaigns || 0),
          upcomingEvents: Number(countsRow?.upcomingEvents || 0),
          totalEngagement: engTotal.toLocaleString(),
          totalReach: '1.24M',
          avgEngagementRate: '4.35%'
        },
        topCreatorOfTheMonth: topCreatorRow
          ? {
              ...topCreatorRow,
              reach_display: '220K Reach',
              ranking_display: '#1 on Campus'
            }
          : defaultTopCreator,
        trendingCreators,
        trendingPosts,
        upcomingEvents,
        activeCampaigns
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Authentication
  router.post('/auth/login', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }
    const normalized = email.trim().toLowerCase();
    try {
      let account = await queryOne(
        'SELECT * FROM students WHERE LOWER(email) = ? OR username = ? LIMIT 1',
        [normalized, email.trim()]
      );
      if (account) {
        const isPasswordValid = account.password_hash
          ? bcrypt.compareSync(password, account.password_hash)
          : false;
        if (!isPasswordValid) {
          return res
            .status(401)
            .json({ success: false, message: 'Invalid credentials. Please verify your password.' });
        }
        return res.json({
          success: true,
          token: signStudentToken(account),
          user: {
            id: account.id,
            student_id: account.student_id,
            name: account.full_name,
            email: account.email,
            username: account.username,
            role: account.role,
            college: account.college_name,
            department: account.department_name,
            course: account.course,
            semester: account.semester,
            year: account.year,
            avatar_url: account.profile_photo,
            creator_category: account.creator_category,
            followers_count: account.followers_count,
            engagement_rate: account.engagement_rate,
            bio: account.bio
          }
        });
      }

      const userAccount = await queryOne('SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1', [normalized]);
      if (!userAccount) {
        return res
          .status(401)
          .json({ success: false, message: 'Student account not found with this email or username' });
      }
      const userValid =
        userAccount.password_hash === password ||
        (userAccount.password_hash?.startsWith('$2') && bcrypt.compareSync(password, userAccount.password_hash));
      if (!userValid) {
        return res
          .status(401)
          .json({ success: false, message: 'Invalid credentials. Please verify your password.' });
      }

      return res.json({
        success: true,
        token: signStudentToken({
          id: userAccount.id,
          student_id: `CB-USER-${String(userAccount.id).padStart(3, '0')}`,
          full_name: userAccount.name,
          email: userAccount.email,
          role: userAccount.role
        }),
        user: {
          id: userAccount.id,
          student_id: `CB-USER-${String(userAccount.id).padStart(3, '0')}`,
          name: userAccount.name,
          email: userAccount.email,
          role: userAccount.role,
          college: userAccount.college,
          department: userAccount.department,
          avatar_url: userAccount.avatar_url
        }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/auth/register', async (req, res) => {
    const {
      full_name,
      email,
      username,
      password,
      college_name,
      department_name,
      course,
      semester,
      creator_category,
      bio
    } = req.body;

    if (!full_name || !email || !username || !password) {
      return res.status(400).json({ success: false, message: 'Name, email, username, and password are required' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim();
    const passwordHash = bcrypt.hashSync(password, 6);
    const avatar = `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(normalizedUsername)}`;
    const sem = Number(semester) || 1;
    const year = Math.ceil(sem / 2);

    try {
      const existing = await queryOne(
        'SELECT id FROM students WHERE LOWER(email) = ? OR username = ? LIMIT 1',
        [normalizedEmail, normalizedUsername]
      );
      if (existing) {
        return res
          .status(400)
          .json({ success: false, message: 'A student account with this email or username already exists' });
      }

      const tempCode = `TMP-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      const insertRes = await query(
        `INSERT INTO students (
           student_id, full_name, email, username, password_hash, profile_photo,
           college_name, department_name, course, semester, year, bio,
           instagram, youtube, linkedin, creator_category, followers_count,
           engagement_rate, account_status, verification_status, is_creator, role
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 100, 3.50, 'active', 'verified', 1, 'student')`,
        [
          tempCode,
          full_name.trim(),
          normalizedEmail,
          normalizedUsername,
          passwordHash,
          avatar,
          college_name || 'Delhi University',
          department_name || 'Computer Science & Engineering',
          course || 'B.Tech CSE',
          sem,
          year,
          bio || `Student creator at ${college_name || 'Delhi University'}`,
          normalizedUsername,
          `${normalizedUsername}Vlogs`,
          normalizedUsername,
          creator_category || 'Lifestyle'
        ]
      );

      const newId = insertRes.insertId;
      const newStudentId = `CB-2026-${String(newId).padStart(5, '0')}`;
      await query('UPDATE students SET student_id = ? WHERE id = ?', [newStudentId, newId]);

      const created = {
        id: newId,
        student_id: newStudentId,
        full_name: full_name.trim(),
        email: normalizedEmail,
        username: normalizedUsername,
        role: 'student',
        college_name: college_name || 'Delhi University',
        department_name: department_name || 'Computer Science & Engineering'
      };

      res.status(201).json({
        success: true,
        token: signStudentToken(created),
        user: {
          id: newId,
          student_id: newStudentId,
          name: created.full_name,
          email: normalizedEmail,
          username: normalizedUsername,
          role: 'student',
          college: created.college_name,
          department: created.department_name,
          avatar_url: avatar
        }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Students Directory & Creators
  router.get('/students', async (req, res) => {
    try {
      const page = Math.max(1, parseInt(req.query.page || '1', 10));
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '24', 10)));
      const offset = (page - 1) * limit;
      const { search, category, college, sortBy } = req.query;

      const conditions = [];
      const params = [];
      if (search) {
        const like = `%${search.trim()}%`;
        conditions.push('(full_name LIKE ? OR username LIKE ? OR student_id LIKE ? OR department_name LIKE ?)');
        params.push(like, like, like, like);
      }
      if (category && category !== 'All') {
        conditions.push('creator_category = ?');
        params.push(category);
      }
      if (college && college !== 'All') {
        conditions.push('college_name LIKE ?');
        params.push(`%${college.trim()}%`);
      }

      const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      let orderSql = 'followers_count DESC';
      if (sortBy === 'engagement') orderSql = 'engagement_rate DESC';
      else if (sortBy === 'newest') orderSql = 'id DESC';
      else if (sortBy === 'name') orderSql = 'full_name ASC';

      const [countRow, rows] = await Promise.all([
        queryOne(`SELECT COUNT(*) AS total FROM students ${whereSql}`, params),
        query(
          `SELECT id, student_id, full_name, email, username, profile_photo, college_name,
                  department_name, course, semester, year, bio, instagram, youtube, linkedin,
                  creator_category, followers_count, engagement_rate, account_status,
                  verification_status, is_creator, role, created_at
           FROM students ${whereSql}
           ORDER BY ${orderSql}
           LIMIT ? OFFSET ?`,
          [...params, limit, offset]
        )
      ]);

      const total = Number(countRow?.total || 0);
      res.json({
        success: true,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        data: rows.map((s) => mapStudentToCreatorDto(s))
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.get('/creators', async (req, res) => {
    try {
      const rows = await query(
        `SELECT id, student_id, full_name, email, username, profile_photo, college_name,
                department_name, course, semester, year, bio, instagram, youtube, linkedin,
                creator_category, followers_count, engagement_rate, account_status,
                verification_status, is_creator, role, created_at
         FROM students
         ORDER BY CASE WHEN verification_status = 'pending' THEN 0 ELSE 1 END, followers_count DESC
         LIMIT 48`
      );
      const data = rows.map((s) =>
        mapStudentToCreatorDto(s, {
          is_spotlight: s.id === 1 || s.id === 5,
          rating: 4.85,
          total_collaborations: 12,
          verification_status: s.verification_status || 'verified'
        })
      );
      res.json({ success: true, count: data.length, data });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/creators', async (req, res) => {
    const {
      name,
      college,
      department,
      instagram,
      youtube,
      followers,
      engagement_rate,
      category,
      avatar_url,
      bio
    } = req.body;

    if (!name || !college) {
      return res.status(400).json({ success: false, message: 'Creator name and college are required' });
    }

    try {
      const suffix = `${Date.now()}${Math.floor(Math.random() * 100)}`;
      const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '.')}_${suffix}`;
      const avatar =
        avatar_url ||
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=500&q=80';
      const followersCount = parseInt(followers || '15000', 10) || 15000;
      const engRate = parseFloat(engagement_rate || '4.2') || 4.2;

      const insertRes = await query(
        `INSERT INTO students (
           student_id, full_name, email, username, password_hash, profile_photo,
           college_name, department_name, course, semester, year, bio,
           instagram, youtube, linkedin, creator_category, followers_count,
           engagement_rate, account_status, verification_status, is_creator, role
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'B.Tech', 4, 2, ?, ?, ?, ?, ?, ?, ?, 'active', 'verified', 1, 'creator')`,
        [
          `TMP-${suffix}`,
          name.trim(),
          `${slug}@campus.edu`,
          slug,
          bcrypt.hashSync('password123', 6),
          avatar,
          college,
          department || 'Media & Communication',
          bio || `Student creator at ${college}`,
          instagram || slug,
          youtube || `${slug}Official`,
          slug,
          category || 'Technology',
          followersCount,
          engRate
        ]
      );

      const newId = insertRes.insertId;
      const studentId = `CB-2026-${String(newId).padStart(5, '0')}`;
      await query('UPDATE students SET student_id = ? WHERE id = ?', [studentId, newId]);
      const created = await queryOne('SELECT * FROM students WHERE id = ?', [newId]);

      res.status(201).json({
        success: true,
        data: mapStudentToCreatorDto(created, {
          is_spotlight: false,
          rating: 4.85,
          total_collaborations: 1
        })
      });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  router.get('/students/:id', async (req, res) => {
    const param = req.params.id;
    const isNum = /^\d+$/.test(param);
    try {
      const student = await queryOne(
        `SELECT id, student_id, full_name, email, username, profile_photo, college_name,
                department_name, course, semester, year, bio, instagram, youtube, linkedin,
                creator_category, followers_count, engagement_rate, account_status,
                verification_status, is_creator, role, created_at
         FROM students
         WHERE ${isNum ? 'id = ?' : 'username = ?'}
         LIMIT 1`,
        [isNum ? parseInt(param, 10) : param]
      );
      if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

      const [postsCountRow, recentPosts, registeredEvents, appliedCampaigns] = await Promise.all([
        queryOne('SELECT COUNT(*) AS cnt FROM posts WHERE author_id = ?', [student.id]),
        query('SELECT * FROM posts WHERE author_id = ? ORDER BY id DESC LIMIT 10', [student.id]),
        query(
          `SELECT e.*
           FROM events e
           INNER JOIN event_registrations er ON er.event_id = e.id
           WHERE er.student_id = ?`,
          [student.id]
        ),
        query(
          `SELECT c.*, ca.status AS app_status, ca.applied_at
           FROM campaigns c
           INNER JOIN campaign_applications ca ON ca.campaign_id = c.id
           WHERE ca.student_id = ?`,
          [student.id]
        )
      ]);

      res.json({
        success: true,
        student: {
          ...student,
          posts_count: Number(postsCountRow?.cnt || 0),
          posts: recentPosts,
          registered_events: registeredEvents,
          applied_campaigns: appliedCampaigns
        }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.put('/students/:id', async (req, res) => {
    const numId = parseInt(req.params.id, 10);
    const allowed = [
      'full_name',
      'college_name',
      'bio',
      'instagram',
      'youtube',
      'linkedin',
      'profile_photo',
      'creator_category',
      'department_name',
      'course'
    ];
    const sets = [];
    const params = [];
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        sets.push(`${field} = ?`);
        params.push(req.body[field]);
      }
    }
    try {
      if (sets.length > 0) {
        await query(`UPDATE students SET ${sets.join(', ')} WHERE id = ?`, [...params, numId]);
      }
      res.json({ success: true, message: 'Profile updated successfully' });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Social Feed (Posts, Likes, Comments)
  router.get('/posts', async (req, res) => {
    try {
      const page = Math.max(1, parseInt(req.query.page || '1', 10));
      const limit = Math.min(50, Math.max(1, parseInt(req.query.limit || '15', 10)));
      const offset = (page - 1) * limit;
      const { feed, type, search, author_id } = req.query;

      const conditions = [];
      const params = [];
      if (author_id) {
        conditions.push('p.author_id = ?');
        params.push(parseInt(author_id, 10));
      }
      if (type && type !== 'all') {
        conditions.push('p.post_type = ?');
        params.push(type);
      }
      if (search) {
        const like = `%${search.trim()}%`;
        conditions.push('(p.content LIKE ? OR p.hashtags LIKE ? OR s.full_name LIKE ?)');
        params.push(like, like, like);
      }

      const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const orderSql =
        feed === 'trending'
          ? '(p.likes_count * 2 + p.comments_count * 3) DESC, p.id DESC'
          : 'p.created_at DESC, p.id DESC';

      const [countRow, posts] = await Promise.all([
        queryOne(
          `SELECT COUNT(*) AS total FROM posts p LEFT JOIN students s ON s.id = p.author_id ${whereSql}`,
          params
        ),
        query(
          `SELECT p.id, p.author_id, p.post_type, p.content, p.media_url, p.hashtags,
                  p.likes_count, p.comments_count, p.shares_count, p.created_at,
                  s.student_id AS author_student_id,
                  s.full_name AS author_name,
                  s.username AS author_username,
                  s.profile_photo AS author_avatar,
                  s.college_name AS author_college,
                  s.creator_category AS author_category
           FROM posts p
           LEFT JOIN students s ON s.id = p.author_id
           ${whereSql}
           ORDER BY ${orderSql}
           LIMIT ? OFFSET ?`,
          [...params, limit, offset]
        )
      ]);

      const total = Number(countRow?.total || 0);
      res.json({ success: true, total, page, limit, totalPages: Math.ceil(total / limit), posts });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/posts', async (req, res) => {
    const { author_id, content, post_type, media_url, hashtags } = req.body;
    if (!content) {
      return res.status(400).json({ success: false, message: 'Post content cannot be empty' });
    }
    const author = parseInt(author_id || '1', 10);
    try {
      const insertRes = await query(
        `INSERT INTO posts (author_id, post_type, content, media_url, hashtags, likes_count, comments_count, shares_count)
         VALUES (?, ?, ?, ?, ?, 0, 0, 0)`,
        [author, post_type || 'image', content, media_url || null, hashtags || '#CampusBuzz #StudentCreator']
      );
      const post = await queryOne(
        `SELECT p.*,
                COALESCE(s.student_id, 'CB-2026-00001') AS author_student_id,
                COALESCE(s.full_name, 'Campus Creator') AS author_name,
                COALESCE(s.username, 'creator') AS author_username,
                COALESCE(s.profile_photo, '') AS author_avatar,
                COALESCE(s.college_name, 'Shoolini University') AS author_college
         FROM posts p
         LEFT JOIN students s ON s.id = p.author_id
         WHERE p.id = ?`,
        [insertRes.insertId]
      );
      await recordActivity(post?.author_name || 'Campus Creator', 'published new campus post', content.slice(0, 60), 'post');
      res.status(201).json({ success: true, post });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.delete('/posts/:id', async (req, res) => {
    const postId = parseInt(req.params.id, 10);
    try {
      await query('DELETE FROM post_likes WHERE post_id = ?', [postId]);
      await query('DELETE FROM post_comments WHERE post_id = ?', [postId]);
      await query('DELETE FROM posts WHERE id = ?', [postId]);
      res.json({ success: true, message: 'Post deleted successfully' });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/posts/:id/like', async (req, res) => {
    const postId = parseInt(req.params.id, 10);
    const studentId = parseInt(req.body.student_id || '1', 10);
    try {
      const existing = await queryOne(
        'SELECT id FROM post_likes WHERE post_id = ? AND student_id = ? LIMIT 1',
        [postId, studentId]
      );
      let liked = false;
      if (existing) {
        await query('DELETE FROM post_likes WHERE post_id = ? AND student_id = ?', [postId, studentId]);
        await query('UPDATE posts SET likes_count = GREATEST(likes_count - 1, 0) WHERE id = ?', [postId]);
        liked = false;
      } else {
        await query('INSERT INTO post_likes (post_id, student_id) VALUES (?, ?)', [postId, studentId]);
        await query('UPDATE posts SET likes_count = likes_count + 1 WHERE id = ?', [postId]);
        liked = true;
      }
      const row = await queryOne('SELECT likes_count FROM posts WHERE id = ?', [postId]);
      res.json({ success: true, liked, likes_count: row ? row.likes_count : 0 });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.get('/posts/:id/comments', async (req, res) => {
    const postId = parseInt(req.params.id, 10);
    try {
      const comments = await query(
        `SELECT pc.id, pc.comment_text, pc.created_at, pc.student_id,
                COALESCE(s.full_name, 'Student') AS author_name,
                COALESCE(s.username, 'student') AS author_username,
                COALESCE(s.profile_photo, '') AS author_avatar
         FROM post_comments pc
         LEFT JOIN students s ON s.id = pc.student_id
         WHERE pc.post_id = ?
         ORDER BY pc.created_at ASC, pc.id ASC`,
        [postId]
      );
      res.json({ success: true, comments });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/posts/:id/comments', async (req, res) => {
    const postId = parseInt(req.params.id, 10);
    const { student_id = 1, comment_text } = req.body;
    const sId = parseInt(student_id, 10);
    if (!comment_text) {
      return res.status(400).json({ success: false, message: 'Comment text is required' });
    }
    try {
      const insertRes = await query(
        'INSERT INTO post_comments (post_id, student_id, comment_text) VALUES (?, ?, ?)',
        [postId, sId, comment_text]
      );
      await query('UPDATE posts SET comments_count = comments_count + 1 WHERE id = ?', [postId]);
      const userRow = await queryOne('SELECT full_name, username, profile_photo FROM students WHERE id = ?', [sId]);
      const commentRow = await queryOne('SELECT created_at FROM post_comments WHERE id = ?', [insertRes.insertId]);

      res.status(201).json({
        success: true,
        comment: {
          id: insertRes.insertId,
          comment_text,
          created_at: commentRow?.created_at || new Date().toISOString(),
          student_id: sId,
          author_name: userRow?.full_name || 'Student',
          author_username: userRow?.username || 'student',
          author_avatar: userRow?.profile_photo || ''
        }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Campaigns
  router.get('/campaigns', async (req, res) => {
    try {
      const { status, category, search } = req.query;
      const conditions = [];
      const params = [];
      if (status && status !== 'all') {
        conditions.push('status = ?');
        params.push(status);
      }
      if (category && category !== 'All') {
        conditions.push('required_category = ?');
        params.push(category);
      }
      if (search) {
        const like = `%${search.trim()}%`;
        conditions.push('(name LIKE ? OR brand_name LIKE ? OR description LIKE ?)');
        params.push(like, like, like);
      }
      const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await query(`SELECT * FROM campaigns ${whereSql} ORDER BY id ASC`, params);
      res.json({ success: true, count: rows.length, data: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/campaigns', async (req, res) => {
    const {
      name,
      brand,
      brand_name,
      description,
      budget,
      deadline,
      application_deadline,
      category,
      rewards,
      target_audience,
      image_url
    } = req.body;

    if (!name || !(brand || brand_name)) {
      return res.status(400).json({ success: false, message: 'Campaign title and brand name are required' });
    }
    try {
      const tempCode = `TMP-CAMP-${Date.now()}`;
      const insertRes = await query(
        `INSERT INTO campaigns (
           campaign_code, name, brand_name, description, image_url, budget,
           rewards, target_audience, required_category, application_deadline,
           start_date, end_date, status, applicants_count
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '2027-01-10', '2027-04-30', 'active', 0)`,
        [
          tempCode,
          name.trim(),
          (brand || brand_name).trim(),
          description || 'Sponsored collegiate creator collaboration.',
          image_url ||
            'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=800&q=80',
          parseFloat(budget || '50000') || 50000,
          rewards || '₹15,000 Stipend + Brand Swag Kit',
          target_audience || 'Student Creators & Ambassadors',
          category || 'Lifestyle',
          application_deadline || deadline || '2026-12-30'
        ]
      );
      const code = `CAMP-2026-${String(insertRes.insertId).padStart(3, '0')}`;
      await query('UPDATE campaigns SET campaign_code = ? WHERE id = ?', [code, insertRes.insertId]);
      const created = await queryOne('SELECT * FROM campaigns WHERE id = ?', [insertRes.insertId]);
      await recordActivity(created?.brand_name || 'Brand Partner', 'launched creator campaign', created?.name || name, 'campaign');
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  router.post('/campaigns/:id/apply', async (req, res) => {
    const campaignId = parseInt(req.params.id, 10);
    const { student_id = 1, portfolio_link, pitch_note } = req.body;
    const sId = parseInt(student_id, 10);
    try {
      const existing = await queryOne(
        'SELECT id FROM campaign_applications WHERE campaign_id = ? AND student_id = ? LIMIT 1',
        [campaignId, sId]
      );
      if (existing) {
        return res.status(400).json({ success: false, message: 'You have already applied for this campaign' });
      }
      await query(
        `INSERT INTO campaign_applications (campaign_id, student_id, portfolio_link, pitch_note, status)
         VALUES (?, ?, ?, ?, 'pending')`,
        [campaignId, sId, portfolio_link || '', pitch_note || 'Interested in campus collaboration']
      );
      await query('UPDATE campaigns SET applicants_count = applicants_count + 1 WHERE id = ?', [campaignId]);
      const [campRow, stuRow] = await Promise.all([
        queryOne('SELECT name FROM campaigns WHERE id = ?', [campaignId]),
        queryOne('SELECT full_name FROM students WHERE id = ?', [sId])
      ]);
      await recordActivity(stuRow?.full_name || 'Student', 'applied for campaign', campRow?.name || `Campaign #${campaignId}`, 'campaign');
      res.json({ success: true, message: 'Campaign application submitted successfully!' });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/campaigns/:id/cancel', async (req, res) => {
    const campaignId = parseInt(req.params.id, 10);
    const sId = parseInt(req.body.student_id || '1', 10);
    try {
      const result = await query(
        'DELETE FROM campaign_applications WHERE campaign_id = ? AND student_id = ?',
        [campaignId, sId]
      );
      if (result.affectedRows > 0) {
        await query('UPDATE campaigns SET applicants_count = GREATEST(applicants_count - 1, 0) WHERE id = ?', [
          campaignId
        ]);
      }
      res.json({ success: true, message: 'Application cancelled successfully.' });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Campus Events
  router.get('/events', async (req, res) => {
    try {
      const { category, search, student_id = 1, status = 'upcoming' } = req.query;
      const sId = parseInt(student_id, 10);
      const conditions = [];
      const params = [sId];

      if (status === 'upcoming') {
        conditions.push("(e.status = 'upcoming' OR e.event_date >= '2026-12-11')");
      } else if (status === 'completed') {
        conditions.push("(e.status = 'completed' OR e.event_date < '2026-12-11')");
      }
      if (category && category !== 'All') {
        conditions.push('e.category = ?');
        params.push(category);
      }
      if (search) {
        const like = `%${search.trim()}%`;
        conditions.push('(e.name LIKE ? OR e.venue LIKE ? OR e.description LIKE ?)');
        params.push(like, like, like);
      }

      const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const orderDir = status === 'completed' ? 'DESC' : 'ASC';
      const data = await query(
        `SELECT e.*, CASE WHEN er.id IS NOT NULL THEN 1 ELSE 0 END AS user_registered
         FROM events e
         LEFT JOIN event_registrations er ON er.event_id = e.id AND er.student_id = ?
         ${whereSql}
         ORDER BY e.event_date ${orderDir}`,
        params
      );
      res.json({ success: true, count: data.length, data });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/events', async (req, res) => {
    const {
      title,
      name,
      date,
      event_date,
      location,
      venue,
      description,
      category,
      max_capacity,
      max_attendees,
      banner_url,
      banner_image
    } = req.body;
    const eventName = (title || name || '').trim();
    if (!eventName) {
      return res.status(400).json({ success: false, message: 'Event title is required' });
    }

    let normalizedDate = event_date || '2026-12-20';
    if (!event_date && date) {
      const parsed = new Date(date.split('•')[0].trim());
      if (!Number.isNaN(parsed.getTime())) normalizedDate = parsed.toISOString().slice(0, 10);
    }

    try {
      const tempCode = `TMP-EVT-${Date.now()}`;
      const insertRes = await query(
        `INSERT INTO events (
           event_code, name, description, banner_image, event_date, start_time, end_time,
           venue, organizer, category, registration_deadline, max_attendees, registered_attendees, status
         ) VALUES (?, ?, ?, ?, ?, '05:00 PM', '09:00 PM', ?, 'CampusBuzz Organizer Board', ?, ?, ?, 1, 'upcoming')`,
        [
          tempCode,
          eventName,
          description || 'Campus creator festival and networking meetup.',
          banner_image ||
            banner_url ||
            'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=800&q=80',
          normalizedDate,
          location || venue || 'Main Campus Auditorium',
          category || 'Technology',
          normalizedDate,
          parseInt(max_attendees || max_capacity || '250', 10) || 250
        ]
      );
      const code = `EVT-2026-${String(insertRes.insertId).padStart(3, '0')}`;
      await query('UPDATE events SET event_code = ? WHERE id = ?', [code, insertRes.insertId]);
      const created = await queryOne('SELECT * FROM events WHERE id = ?', [insertRes.insertId]);
      await recordActivity('CampusBuzz Organizer Board', 'published upcoming event', created?.name || eventName, 'event');
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  router.post('/events/:id/register', async (req, res) => {
    const eventId = parseInt(req.params.id, 10);
    const studentId = parseInt(req.body.student_id || '1', 10);
    try {
      const existing = await queryOne(
        'SELECT id FROM event_registrations WHERE event_id = ? AND student_id = ? LIMIT 1',
        [eventId, studentId]
      );
      if (existing) {
        return res.status(400).json({ success: false, message: 'Already registered for this event' });
      }
      await query('INSERT INTO event_registrations (event_id, student_id) VALUES (?, ?)', [
        eventId,
        studentId
      ]);
      await query('UPDATE events SET registered_attendees = registered_attendees + 1 WHERE id = ?', [eventId]);
      const [eventRow, stuRow] = await Promise.all([
        queryOne('SELECT * FROM events WHERE id = ?', [eventId]),
        queryOne('SELECT full_name FROM students WHERE id = ?', [studentId])
      ]);
      await recordActivity(stuRow?.full_name || 'Student', 'registered for campus event', eventRow?.name || `Event #${eventId}`, 'event');
      res.json({
        success: true,
        message: `Registration confirmed for ${eventRow ? eventRow.name : 'event'}!`,
        event: eventRow
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/events/:id/unregister', async (req, res) => {
    const eventId = parseInt(req.params.id, 10);
    const studentId = parseInt(req.body.student_id || '1', 10);
    try {
      const result = await query('DELETE FROM event_registrations WHERE event_id = ? AND student_id = ?', [
        eventId,
        studentId
      ]);
      if (result.affectedRows > 0) {
        await query(
          'UPDATE events SET registered_attendees = GREATEST(registered_attendees - 1, 0) WHERE id = ?',
          [eventId]
        );
      }
      const eventRow = await queryOne('SELECT * FROM events WHERE id = ?', [eventId]);
      res.json({
        success: true,
        message: `Registration cancelled for ${eventRow ? eventRow.name : 'event'}.`,
        event: eventRow
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Collaborations & Chat Messaging (Relational JOIN)
  router.get('/collaborations', async (req, res) => {
    try {
      const data = await query(
        `SELECT col.id, col.campaign_id, col.creator_id, col.project_status,
                col.compensation, col.deliverables_summary, col.updated_at,
                cmp.name AS campaign_name, cmp.brand_name,
                cr.name AS creator_name, cr.avatar_url AS creator_avatar
         FROM collaborations col
         LEFT JOIN campaigns cmp ON cmp.id = col.campaign_id
         LEFT JOIN creators cr ON cr.id = col.creator_id
         ORDER BY col.id ASC`
      );
      res.json({ success: true, data });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.put('/collaborations/:id', async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const { project_status } = req.body;
    if (!project_status) {
      return res.status(400).json({ success: false, message: 'project_status is required' });
    }
    try {
      const result = await query(
        'UPDATE collaborations SET project_status = ?, updated_at = NOW() WHERE id = ?',
        [project_status, id]
      );
      if (result.affectedRows === 0) {
        return res.status(404).json({ success: false, message: 'Collaboration not found' });
      }
      const updated = await queryOne(
        `SELECT col.id, col.campaign_id, col.creator_id, col.project_status,
                col.compensation, col.deliverables_summary, col.updated_at,
                cmp.name AS campaign_name, cmp.brand_name,
                cr.name AS creator_name, cr.avatar_url AS creator_avatar
         FROM collaborations col
         LEFT JOIN campaigns cmp ON cmp.id = col.campaign_id
         LEFT JOIN creators cr ON cr.id = col.creator_id
         WHERE col.id = ?`,
        [id]
      );
      await recordActivity(updated?.creator_name || 'Creator', `updated collaboration status (${project_status})`, updated?.campaign_name || `Collab #${id}`, 'collab');
      res.json({ success: true, data: updated });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.get('/collaborations/:id/messages', async (req, res) => {
    const id = parseInt(req.params.id, 10);
    try {
      const messages = await query(
        'SELECT * FROM messages WHERE collaboration_id = ? ORDER BY created_at ASC, id ASC',
        [id]
      );
      res.json({ success: true, data: messages });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/collaborations/:id/messages', async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const { sender_name, sender_role, text } = req.body;
    if (!text) return res.status(400).json({ success: false, message: 'Message text is required' });
    try {
      const insertRes = await query(
        'INSERT INTO messages (collaboration_id, sender_name, sender_role, text) VALUES (?, ?, ?, ?)',
        [id, sender_name || 'Student Creator', sender_role || 'creator', text]
      );
      const created = await queryOne('SELECT * FROM messages WHERE id = ?', [insertRes.insertId]);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Analytics & Admin Governance
  router.get('/analytics', async (req, res) => {
    try {
      const [metricsRow, campRow, pRow, acts] = await Promise.all([
        queryOne(
          `SELECT COUNT(*) AS creators_cnt,
                  ROUND(AVG(engagement_rate), 2) AS avg_eng,
                  COUNT(DISTINCT college_name) AS colleges_cnt
           FROM students WHERE followers_count >= 5000`
        ),
        queryOne("SELECT COUNT(*) AS cnt FROM campaigns WHERE status = 'active'"),
        queryOne('SELECT COUNT(*) AS cnt FROM posts'),
        query('SELECT * FROM activity_log ORDER BY id DESC LIMIT 8')
      ]);

      res.json({
        success: true,
        overview: {
          totalCreators: Number(metricsRow?.creators_cnt || 0),
          totalReach: '1.24M',
          engagementRate: `${metricsRow?.avg_eng || '4.35'}%`,
          activeCampaigns: Number(campRow?.cnt || 0),
          socialEngagements: `${Number(pRow?.cnt || 0).toLocaleString()}+`,
          colleges: Number(metricsRow?.colleges_cnt || 12)
        },
        chartData: initialData.engagementChartData,
        recentActivities: acts.length > 0 ? acts : initialData.activities || []
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.get('/admin/overview', async (req, res) => {
    try {
      const [sRow, verRow, penRow, cRow, eRow] = await Promise.all([
        queryOne('SELECT COUNT(*) AS cnt FROM students'),
        queryOne("SELECT COUNT(*) AS cnt FROM students WHERE verification_status = 'verified'"),
        queryOne("SELECT COUNT(*) AS cnt FROM students WHERE verification_status = 'pending'"),
        queryOne('SELECT COUNT(*) AS cnt FROM campaigns'),
        queryOne('SELECT COUNT(*) AS cnt FROM events')
      ]);
      res.json({
        success: true,
        stats: {
          mode: 'mysql',
          active: true,
          database: dbName(),
          version: getMysqlVersion(),
          totalStudents: Number(sRow?.cnt || 0),
          verifiedCreators: Number(verRow?.cnt || 0),
          pendingCreators: Number(penRow?.cnt || 0),
          totalCampaigns: Number(cRow?.cnt || 0),
          totalEvents: Number(eRow?.cnt || 0)
        }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.put('/admin/verify-creator/:id', async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const { status } = req.body;
    if (!['verified', 'pending', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid verification status' });
    }
    try {
      await query('UPDATE students SET verification_status = ? WHERE id = ?', [status, id]);
      const stu = await queryOne('SELECT full_name FROM students WHERE id = ?', [id]);
      if (stu?.full_name) {
        await query('UPDATE creators SET verification_status = ? WHERE name = ?', [status, stu.full_name]);
      }
      await recordActivity('Admin Karan', `${status} creator profile`, stu?.full_name || `Student #${id}`, 'creator');
      res.json({ success: true, message: `Creator verification status updated to ${status}` });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
}

module.exports = { createMysqlRouter };
