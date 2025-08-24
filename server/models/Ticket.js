const db = require('../config/database');
const SLAPolicy = require('./SLAPolicy');

class Ticket {
  constructor(data) {
    this.id = data.id;
    this.ticketNumber = data.ticket_number;
    this.subject = data.subject;
    this.description = data.description;
    this.categoryId = data.category_id;
    this.priority = data.priority;
    this.status = data.status;
    this.requesterId = data.requester_id;
    this.assignedTo = data.assigned_to;
    this.slaPolicyId = data.sla_policy_id;
    this.slaDueDate = data.sla_due_date;
    this.firstResponseAt = data.first_response_at;
    this.resolvedAt = data.resolved_at;
    this.closedAt = data.closed_at;
    this.createdAt = data.created_at;
    this.updatedAt = data.updated_at;
  }

  // Generate unique ticket number
  static async generateTicketNumber() {
    const year = new Date().getFullYear();
    const query = `
      SELECT COUNT(*) as count 
      FROM tickets 
      WHERE ticket_number LIKE 'IT-${year}-%'
    `;
    
    const result = await db.query(query);
    const count = parseInt(result.rows[0].count) + 1;
    return `IT-${year}-${count.toString().padStart(4, '0')}`;
  }

  // Create a new ticket
  static async create({ subject, description, categoryId, priority, requesterId, assignedTo = null }) {
    const client = await db.getClient();
    
    try {
      await client.query('BEGIN');
      
      // Generate ticket number
      const ticketNumber = await Ticket.generateTicketNumber();
      
      // Get SLA policy for priority
      const slaPolicy = await SLAPolicy.findByPriority(priority);
      const slaDueDate = slaPolicy ? slaPolicy.calculateDueDate() : null;
      
      // Insert ticket
      const ticketQuery = `
        INSERT INTO tickets (
          ticket_number, subject, description, category_id, priority, 
          requester_id, assigned_to, sla_policy_id, sla_due_date
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *
      `;
      
      const ticketResult = await client.query(ticketQuery, [
        ticketNumber, subject, description, categoryId, priority,
        requesterId, assignedTo, slaPolicy?.id, slaDueDate
      ]);
      
      const ticket = new Ticket(ticketResult.rows[0]);
      
      // Log audit entry
      await client.query(`
        INSERT INTO ticket_audit_log (ticket_id, user_id, action, new_value)
        VALUES ($1, $2, 'created', $3)
      `, [ticket.id, requesterId, `Ticket created with priority: ${priority}`]);
      
      await client.query('COMMIT');
      return ticket;
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Find ticket by ID with related data
  static async findById(id, includeRelated = true) {
    let query = 'SELECT * FROM tickets WHERE id = $1';
    
    if (includeRelated) {
      query = `
        SELECT 
          t.*,
          c.name as category_name,
          c.color as category_color,
          r.name as requester_name,
          r.email as requester_email,
          a.name as assigned_name,
          a.email as assigned_email,
          s.name as sla_policy_name
        FROM tickets t
        LEFT JOIN categories c ON t.category_id = c.id
        LEFT JOIN users r ON t.requester_id = r.id
        LEFT JOIN users a ON t.assigned_to = a.id
        LEFT JOIN sla_policies s ON t.sla_policy_id = s.id
        WHERE t.id = $1
      `;
    }
    
    const result = await db.query(query, [id]);
    
    if (result.rows.length === 0) {
      return null;
    }
    
    return new Ticket(result.rows[0]);
  }

  // Find ticket by ticket number
  static async findByTicketNumber(ticketNumber) {
    const query = 'SELECT * FROM tickets WHERE ticket_number = $1';
    const result = await db.query(query, [ticketNumber]);
    
    if (result.rows.length === 0) {
      return null;
    }
    
    return new Ticket(result.rows[0]);
  }

  // Get tickets with filters and pagination
  static async findAll(filters = {}, page = 1, limit = 20) {
    let query = `
      SELECT 
        t.*,
        c.name as category_name,
        c.color as category_color,
        r.name as requester_name,
        a.name as assigned_name
      FROM tickets t
      LEFT JOIN categories c ON t.category_id = c.id
      LEFT JOIN users r ON t.requester_id = r.id
      LEFT JOIN users a ON t.assigned_to = a.id
      WHERE 1=1
    `;
    
    const params = [];
    let paramCount = 1;
    
    // Apply filters
    if (filters.status) {
      query += ` AND t.status = $${paramCount}`;
      params.push(filters.status);
      paramCount++;
    }
    
    if (filters.priority) {
      query += ` AND t.priority = $${paramCount}`;
      params.push(filters.priority);
      paramCount++;
    }
    
    if (filters.categoryId) {
      query += ` AND t.category_id = $${paramCount}`;
      params.push(filters.categoryId);
      paramCount++;
    }
    
    if (filters.assignedTo) {
      query += ` AND t.assigned_to = $${paramCount}`;
      params.push(filters.assignedTo);
      paramCount++;
    }
    
    if (filters.requesterId) {
      query += ` AND t.requester_id = $${paramCount}`;
      params.push(filters.requesterId);
      paramCount++;
    }
    
    // Add ordering and pagination
    query += ` ORDER BY t.created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    params.push(limit, (page - 1) * limit);
    
    const result = await db.query(query, params);
    return result.rows.map(row => new Ticket(row));
  }

  // Update ticket
  async update(data, userId) {
    const client = await db.getClient();
    
    try {
      await client.query('BEGIN');
      
      const fields = [];
      const values = [];
      let paramCount = 1;
      const auditEntries = [];

      // Build dynamic update query and track changes
      Object.keys(data).forEach(key => {
        if (key !== 'id') {
          const dbKey = key === 'categoryId' ? 'category_id' :
                       key === 'requesterId' ? 'requester_id' :
                       key === 'assignedTo' ? 'assigned_to' :
                       key === 'slaPolicyId' ? 'sla_policy_id' :
                       key === 'slaDueDate' ? 'sla_due_date' :
                       key === 'firstResponseAt' ? 'first_response_at' :
                       key === 'resolvedAt' ? 'resolved_at' :
                       key === 'closedAt' ? 'closed_at' : key;
          
          fields.push(`${dbKey} = $${paramCount}`);
          values.push(data[key]);
          
          // Track changes for audit
          auditEntries.push({
            field: key,
            oldValue: this[key],
            newValue: data[key]
          });
          
          paramCount++;
        }
      });

      if (fields.length === 0) {
        return this;
      }

      values.push(this.id);
      const query = `
        UPDATE tickets 
        SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
        WHERE id = $${paramCount}
        RETURNING *
      `;

      const result = await client.query(query, values);
      
      // Log audit entries
      for (const entry of auditEntries) {
        if (entry.oldValue !== entry.newValue) {
          await client.query(`
            INSERT INTO ticket_audit_log (ticket_id, user_id, action, field_name, old_value, new_value)
            VALUES ($1, $2, 'updated', $3, $4, $5)
          `, [this.id, userId, entry.field, String(entry.oldValue), String(entry.newValue)]);
        }
      }
      
      await client.query('COMMIT');
      return new Ticket(result.rows[0]);
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Assign ticket to agent
  async assign(agentId, userId) {
    return await this.update({ 
      assignedTo: agentId, 
      status: 'assigned' 
    }, userId);
  }

  // Mark ticket as resolved
  async resolve(userId) {
    return await this.update({ 
      status: 'resolved', 
      resolvedAt: new Date() 
    }, userId);
  }

  // Close ticket
  async close(userId) {
    return await this.update({ 
      status: 'closed', 
      closedAt: new Date() 
    }, userId);
  }

  // Get SLA status
  getSLAStatus() {
    if (!this.slaDueDate) return 'no-sla';
    return SLAPolicy.getSLAStatus(this.slaDueDate, this.resolvedAt);
  }

  // Get ticket comments
  async getComments() {
    const query = `
      SELECT 
        tc.*,
        u.name as user_name,
        u.role as user_role
      FROM ticket_comments tc
      JOIN users u ON tc.user_id = u.id
      WHERE tc.ticket_id = $1
      ORDER BY tc.created_at ASC
    `;
    
    const result = await db.query(query, [this.id]);
    return result.rows;
  }

  // Add comment to ticket
  async addComment(userId, comment, isInternal = false) {
    const query = `
      INSERT INTO ticket_comments (ticket_id, user_id, comment, is_internal)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;
    
    const result = await db.query(query, [this.id, userId, comment, isInternal]);
    
    // Update first response time if this is the first agent response
    if (!this.firstResponseAt && !isInternal) {
      await this.update({ firstResponseAt: new Date() }, userId);
    }
    
    return result.rows[0];
  }

  // Convert to JSON
  toJSON() {
    return {
      id: this.id,
      ticketNumber: this.ticketNumber,
      subject: this.subject,
      description: this.description,
      categoryId: this.categoryId,
      priority: this.priority,
      status: this.status,
      requesterId: this.requesterId,
      assignedTo: this.assignedTo,
      slaPolicyId: this.slaPolicyId,
      slaDueDate: this.slaDueDate,
      firstResponseAt: this.firstResponseAt,
      resolvedAt: this.resolvedAt,
      closedAt: this.closedAt,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      slaStatus: this.getSLAStatus()
    };
  }
}

module.exports = Ticket;