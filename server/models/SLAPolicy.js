const db = require('../config/database');

class SLAPolicy {
  constructor(data) {
    this.id = data.id;
    this.name = data.name;
    this.priority = data.priority;
    this.responseTimeHours = data.response_time_hours;
    this.resolutionTimeHours = data.resolution_time_hours;
    this.isActive = data.is_active;
    this.createdAt = data.created_at;
  }

  // Create a new SLA policy
  static async create({ name, priority, responseTimeHours, resolutionTimeHours }) {
    const query = `
      INSERT INTO sla_policies (name, priority, response_time_hours, resolution_time_hours)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;
    
    const result = await db.query(query, [name, priority, responseTimeHours, resolutionTimeHours]);
    return new SLAPolicy(result.rows[0]);
  }

  // Find SLA policy by ID
  static async findById(id) {
    const query = 'SELECT * FROM sla_policies WHERE id = $1 AND is_active = true';
    const result = await db.query(query, [id]);
    
    if (result.rows.length === 0) {
      return null;
    }
    
    return new SLAPolicy(result.rows[0]);
  }

  // Find SLA policy by priority
  static async findByPriority(priority) {
    const query = 'SELECT * FROM sla_policies WHERE priority = $1 AND is_active = true';
    const result = await db.query(query, [priority]);
    
    if (result.rows.length === 0) {
      return null;
    }
    
    return new SLAPolicy(result.rows[0]);
  }

  // Get all active SLA policies
  static async findAll() {
    const query = `
      SELECT * FROM sla_policies 
      WHERE is_active = true 
      ORDER BY 
        CASE priority 
          WHEN 'urgent' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
        END
    `;
    const result = await db.query(query);
    return result.rows.map(row => new SLAPolicy(row));
  }

  // Calculate SLA due date from creation time
  calculateDueDate(createdAt = new Date()) {
    const dueDate = new Date(createdAt);
    dueDate.setHours(dueDate.getHours() + this.resolutionTimeHours);
    return dueDate;
  }

  // Calculate first response due date
  calculateResponseDueDate(createdAt = new Date()) {
    const dueDate = new Date(createdAt);
    dueDate.setHours(dueDate.getHours() + this.responseTimeHours);
    return dueDate;
  }

  // Check if SLA is breached
  static isSLABreached(slaDueDate) {
    return new Date() > new Date(slaDueDate);
  }

  // Get SLA status for a ticket
  static getSLAStatus(slaDueDate, resolvedAt = null) {
    const now = new Date();
    const dueDate = new Date(slaDueDate);
    
    if (resolvedAt) {
      // Ticket is resolved
      return new Date(resolvedAt) <= dueDate ? 'met' : 'breached';
    }
    
    // Ticket is still open
    if (now > dueDate) {
      return 'breached';
    }
    
    // Calculate time remaining
    const hoursRemaining = (dueDate - now) / (1000 * 60 * 60);
    
    if (hoursRemaining <= 2) {
      return 'at-risk';
    }
    
    return 'on-track';
  }

  // Update SLA policy
  async update(data) {
    const fields = [];
    const values = [];
    let paramCount = 1;

    // Build dynamic update query
    Object.keys(data).forEach(key => {
      if (key !== 'id') {
        const dbKey = key === 'responseTimeHours' ? 'response_time_hours' : 
                     key === 'resolutionTimeHours' ? 'resolution_time_hours' : key;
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
      UPDATE sla_policies 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `;

    const result = await db.query(query, values);
    return new SLAPolicy(result.rows[0]);
  }

  // Soft delete SLA policy
  async deactivate() {
    const query = `
      UPDATE sla_policies 
      SET is_active = false
      WHERE id = $1
      RETURNING *
    `;
    
    const result = await db.query(query, [this.id]);
    return new SLAPolicy(result.rows[0]);
  }

  // Convert to JSON
  toJSON() {
    return {
      id: this.id,
      name: this.name,
      priority: this.priority,
      responseTimeHours: this.responseTimeHours,
      resolutionTimeHours: this.resolutionTimeHours,
      isActive: this.isActive,
      createdAt: this.createdAt
    };
  }
}

module.exports = SLAPolicy;