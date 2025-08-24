const db = require('../config/database');

class Category {
  constructor(data) {
    this.id = data.id;
    this.name = data.name;
    this.description = data.description;
    this.color = data.color;
    this.isActive = data.is_active;
    this.createdAt = data.created_at;
  }

  // Create a new category
  static async create({ name, description, color }) {
    const query = `
      INSERT INTO categories (name, description, color)
      VALUES ($1, $2, $3)
      RETURNING *
    `;
    
    const result = await db.query(query, [name, description, color]);
    return new Category(result.rows[0]);
  }

  // Find category by ID
  static async findById(id) {
    const query = 'SELECT * FROM categories WHERE id = $1 AND is_active = true';
    const result = await db.query(query, [id]);
    
    if (result.rows.length === 0) {
      return null;
    }
    
    return new Category(result.rows[0]);
  }

  // Find category by name
  static async findByName(name) {
    const query = 'SELECT * FROM categories WHERE name = $1 AND is_active = true';
    const result = await db.query(query, [name]);
    
    if (result.rows.length === 0) {
      return null;
    }
    
    return new Category(result.rows[0]);
  }

  // Get all active categories
  static async findAll() {
    const query = 'SELECT * FROM categories WHERE is_active = true ORDER BY name ASC';
    const result = await db.query(query);
    return result.rows.map(row => new Category(row));
  }

  // Update category
  async update(data) {
    const fields = [];
    const values = [];
    let paramCount = 1;

    // Build dynamic update query
    Object.keys(data).forEach(key => {
      if (key !== 'id') {
        fields.push(`${key} = $${paramCount}`);
        values.push(data[key]);
        paramCount++;
      }
    });

    if (fields.length === 0) {
      return this;
    }

    values.push(this.id);
    const query = `
      UPDATE categories 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `;

    const result = await db.query(query, values);
    return new Category(result.rows[0]);
  }

  // Soft delete category
  async deactivate() {
    const query = `
      UPDATE categories 
      SET is_active = false
      WHERE id = $1
      RETURNING *
    `;
    
    const result = await db.query(query, [this.id]);
    return new Category(result.rows[0]);
  }

  // Get ticket count for this category
  async getTicketCount() {
    const query = `
      SELECT COUNT(*) as count 
      FROM tickets 
      WHERE category_id = $1 AND status != 'closed'
    `;
    
    const result = await db.query(query, [this.id]);
    return parseInt(result.rows[0].count);
  }

  // Convert to JSON
  toJSON() {
    return {
      id: this.id,
      name: this.name,
      description: this.description,
      color: this.color,
      isActive: this.isActive,
      createdAt: this.createdAt
    };
  }
}

module.exports = Category;