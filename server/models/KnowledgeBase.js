const db = require('../config/database');

class KnowledgeBase {
  constructor(data) {
    this.id = data.id;
    this.title = data.title;
    this.content = data.content;
    this.categoryId = data.category_id;
    this.createdBy = data.created_by;
    this.isPublished = data.is_published;
    this.viewCount = data.view_count;
    this.createdAt = data.created_at;
    this.updatedAt = data.updated_at;
  }

  // Create a new knowledge base article
  static async create({ title, content, categoryId, createdBy }) {
    const query = `
      INSERT INTO kb_articles (title, content, category_id, created_by)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;
    
    const result = await db.query(query, [title, content, categoryId, createdBy]);
    return new KnowledgeBase(result.rows[0]);
  }

  // Find article by ID
  static async findById(id) {
    const query = `
      SELECT 
        kb.*,
        c.name as category_name,
        u.name as author_name
      FROM kb_articles kb
      LEFT JOIN categories c ON kb.category_id = c.id
      LEFT JOIN users u ON kb.created_by = u.id
      WHERE kb.id = $1
    `;
    
    const result = await db.query(query, [id]);
    
    if (result.rows.length === 0) {
      return null;
    }
    
    return new KnowledgeBase(result.rows[0]);
  }

  // Search articles by title or content
  static async search(searchTerm, categoryId = null, publishedOnly = true) {
    let query = `
      SELECT 
        kb.*,
        c.name as category_name,
        u.name as author_name,
        ts_rank(to_tsvector('english', kb.title || ' ' || kb.content), plainto_tsquery('english', $1)) as rank
      FROM kb_articles kb
      LEFT JOIN categories c ON kb.category_id = c.id
      LEFT JOIN users u ON kb.created_by = u.id
      WHERE to_tsvector('english', kb.title || ' ' || kb.content) @@ plainto_tsquery('english', $1)
    `;
    
    const params = [searchTerm];
    let paramCount = 2;
    
    if (publishedOnly) {
      query += ` AND kb.is_published = true`;
    }
    
    if (categoryId) {
      query += ` AND kb.category_id = $${paramCount}`;
      params.push(categoryId);
      paramCount++;
    }
    
    query += ` ORDER BY rank DESC, kb.view_count DESC`;
    
    const result = await db.query(query, params);
    return result.rows.map(row => new KnowledgeBase(row));
  }

  // Get all articles with filters
  static async findAll(filters = {}, page = 1, limit = 20) {
    let query = `
      SELECT 
        kb.*,
        c.name as category_name,
        u.name as author_name
      FROM kb_articles kb
      LEFT JOIN categories c ON kb.category_id = c.id
      LEFT JOIN users u ON kb.created_by = u.id
      WHERE 1=1
    `;
    
    const params = [];
    let paramCount = 1;
    
    // Apply filters
    if (filters.categoryId) {
      query += ` AND kb.category_id = $${paramCount}`;
      params.push(filters.categoryId);
      paramCount++;
    }
    
    if (filters.isPublished !== undefined) {
      query += ` AND kb.is_published = $${paramCount}`;
      params.push(filters.isPublished);
      paramCount++;
    }
    
    if (filters.createdBy) {
      query += ` AND kb.created_by = $${paramCount}`;
      params.push(filters.createdBy);
      paramCount++;
    }
    
    // Add ordering and pagination
    query += ` ORDER BY kb.updated_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    params.push(limit, (page - 1) * limit);
    
    const result = await db.query(query, params);
    return result.rows.map(row => new KnowledgeBase(row));
  }

  // Get popular articles
  static async getPopular(limit = 10) {
    const query = `
      SELECT 
        kb.*,
        c.name as category_name,
        u.name as author_name
      FROM kb_articles kb
      LEFT JOIN categories c ON kb.category_id = c.id
      LEFT JOIN users u ON kb.created_by = u.id
      WHERE kb.is_published = true
      ORDER BY kb.view_count DESC, kb.updated_at DESC
      LIMIT $1
    `;
    
    const result = await db.query(query, [limit]);
    return result.rows.map(row => new KnowledgeBase(row));
  }

  // Get articles by category
  static async findByCategory(categoryId, publishedOnly = true) {
    let query = `
      SELECT 
        kb.*,
        c.name as category_name,
        u.name as author_name
      FROM kb_articles kb
      LEFT JOIN categories c ON kb.category_id = c.id
      LEFT JOIN users u ON kb.created_by = u.id
      WHERE kb.category_id = $1
    `;
    
    const params = [categoryId];
    
    if (publishedOnly) {
      query += ` AND kb.is_published = true`;
    }
    
    query += ` ORDER BY kb.updated_at DESC`;
    
    const result = await db.query(query, params);
    return result.rows.map(row => new KnowledgeBase(row));
  }

  // Update article
  async update(data) {
    const fields = [];
    const values = [];
    let paramCount = 1;

    // Build dynamic update query
    Object.keys(data).forEach(key => {
      if (key !== 'id') {
        const dbKey = key === 'categoryId' ? 'category_id' :
                     key === 'createdBy' ? 'created_by' :
                     key === 'isPublished' ? 'is_published' :
                     key === 'viewCount' ? 'view_count' : key;
        fields.push(`${dbKey} = $${paramCount}`);
        values.push(data[key]);
        paramCount++;
      }
    });

    if (fields.length === 0) {
      return this;
    }

    values.push(this.id);
    const query = `
      UPDATE kb_articles 
      SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramCount}
      RETURNING *
    `;

    const result = await db.query(query, values);
    return new KnowledgeBase(result.rows[0]);
  }

  // Publish article
  async publish() {
    return await this.update({ isPublished: true });
  }

  // Unpublish article
  async unpublish() {
    return await this.update({ isPublished: false });
  }

  // Increment view count
  async incrementViewCount() {
    const query = `
      UPDATE kb_articles 
      SET view_count = view_count + 1
      WHERE id = $1
      RETURNING view_count
    `;
    
    const result = await db.query(query, [this.id]);
    this.viewCount = result.rows[0].view_count;
    return this.viewCount;
  }

  // Delete article
  async delete() {
    const query = 'DELETE FROM kb_articles WHERE id = $1';
    await db.query(query, [this.id]);
    return true;
  }

  // Get related articles (same category, excluding current)
  async getRelatedArticles(limit = 5) {
    const query = `
      SELECT 
        kb.*,
        c.name as category_name
      FROM kb_articles kb
      LEFT JOIN categories c ON kb.category_id = c.id
      WHERE kb.category_id = $1 AND kb.id != $2 AND kb.is_published = true
      ORDER BY kb.view_count DESC, kb.updated_at DESC
      LIMIT $3
    `;
    
    const result = await db.query(query, [this.categoryId, this.id, limit]);
    return result.rows.map(row => new KnowledgeBase(row));
  }

  // Convert to JSON
  toJSON() {
    return {
      id: this.id,
      title: this.title,
      content: this.content,
      categoryId: this.categoryId,
      createdBy: this.createdBy,
      isPublished: this.isPublished,
      viewCount: this.viewCount,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }
}

module.exports = KnowledgeBase;