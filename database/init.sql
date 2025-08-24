-- IT Support Tool Database Initialization
-- This file combines schema and seed data for Docker initialization

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table (end-users, agents, admins)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('end-user', 'agent', 'admin')),
    department VARCHAR(100),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Categories table
CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    color VARCHAR(7), -- Hex color code
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- SLA policies table
CREATE TABLE sla_policies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    priority VARCHAR(20) NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    response_time_hours INTEGER NOT NULL, -- Hours to first response
    resolution_time_hours INTEGER NOT NULL, -- Hours to resolution
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Tickets table
CREATE TABLE tickets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_number VARCHAR(20) UNIQUE NOT NULL, -- Auto-generated: IT-2024-0001
    subject VARCHAR(500) NOT NULL,
    description TEXT NOT NULL,
    category_id UUID REFERENCES categories(id),
    priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'assigned', 'in-progress', 'resolved', 'closed')),
    requester_id UUID NOT NULL REFERENCES users(id),
    assigned_to UUID REFERENCES users(id),
    sla_policy_id UUID REFERENCES sla_policies(id),
    sla_due_date TIMESTAMP WITH TIME ZONE,
    first_response_at TIMESTAMP WITH TIME ZONE,
    resolved_at TIMESTAMP WITH TIME ZONE,
    closed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Ticket comments/updates table
CREATE TABLE ticket_comments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id),
    comment TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT false, -- Internal notes vs public comments
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Knowledge base articles table
CREATE TABLE kb_articles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(500) NOT NULL,
    content TEXT NOT NULL,
    category_id UUID REFERENCES categories(id),
    created_by UUID NOT NULL REFERENCES users(id),
    is_published BOOLEAN DEFAULT false,
    view_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Ticket attachments table
CREATE TABLE ticket_attachments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    filename VARCHAR(255) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    file_size INTEGER NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Audit log for ticket changes
CREATE TABLE ticket_audit_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id),
    action VARCHAR(50) NOT NULL, -- 'created', 'updated', 'assigned', 'resolved', etc.
    field_name VARCHAR(100), -- Which field was changed
    old_value TEXT,
    new_value TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX idx_tickets_status ON tickets(status);
CREATE INDEX idx_tickets_priority ON tickets(priority);
CREATE INDEX idx_tickets_assigned_to ON tickets(assigned_to);
CREATE INDEX idx_tickets_requester_id ON tickets(requester_id);
CREATE INDEX idx_tickets_category_id ON tickets(category_id);
CREATE INDEX idx_tickets_created_at ON tickets(created_at);
CREATE INDEX idx_tickets_sla_due_date ON tickets(sla_due_date);
CREATE INDEX idx_ticket_comments_ticket_id ON ticket_comments(ticket_id);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers to automatically update updated_at
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_tickets_updated_at BEFORE UPDATE ON tickets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_kb_articles_updated_at BEFORE UPDATE ON kb_articles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert default categories
INSERT INTO categories (name, description, color) VALUES
('Hardware', 'Computer hardware, peripherals, and equipment issues', '#FF6B6B'),
('Software', 'Application issues, software installation, and licensing', '#4ECDC4'),
('Network', 'Internet connectivity, VPN, and network access issues', '#45B7D1'),
('Access', 'Account access, password resets, and permissions', '#96CEB4'),
('Email', 'Email setup, Outlook issues, and mail delivery problems', '#FFEAA7'),
('Phone', 'Phone system, voicemail, and telecommunications', '#DDA0DD'),
('Printer', 'Printer setup, driver issues, and printing problems', '#98D8C8'),
('Security', 'Security incidents, malware, and policy violations', '#F7DC6F');

-- Insert default SLA policies
INSERT INTO sla_policies (name, priority, response_time_hours, resolution_time_hours) VALUES
('Standard Low Priority', 'low', 24, 72),
('Standard Medium Priority', 'medium', 8, 24),
('Standard High Priority', 'high', 4, 8),
('Critical Urgent', 'urgent', 1, 4);

-- Insert sample admin user (password: admin123)
INSERT INTO users (name, email, password_hash, role, department) VALUES
('System Administrator', 'admin@company.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin', 'IT'),
('John Agent', 'john.agent@company.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'agent', 'IT'),
('Jane User', 'jane.user@company.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'end-user', 'Marketing'),
('Bob Support', 'bob.support@company.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'agent', 'IT');

-- Insert sample knowledge base articles
INSERT INTO kb_articles (title, content, category_id, created_by, is_published) VALUES
(
    'How to Reset Your Password',
    '# Password Reset Instructions

## Self-Service Reset
1. Go to the login page
2. Click "Forgot Password"
3. Enter your email address
4. Check your email for reset instructions

## Contact IT Support
If self-service doesn''t work:
- Call: ext. 1234
- Email: support@company.com
- Submit a ticket through the portal

## Password Requirements
- Minimum 8 characters
- Must include uppercase, lowercase, number, and special character
- Cannot reuse last 5 passwords',
    (SELECT id FROM categories WHERE name = 'Access'),
    (SELECT id FROM users WHERE email = 'admin@company.com'),
    true
),
(
    'VPN Setup Guide',
    '# VPN Configuration

## Windows Setup
1. Download the VPN client from the IT portal
2. Install with administrator privileges
3. Use your domain credentials to connect

## Mac Setup
1. Open System Preferences > Network
2. Click + to add new connection
3. Select VPN > IKEv2
4. Enter server details provided by IT

## Troubleshooting
- Ensure you''re connected to internet
- Try different server locations
- Contact IT if connection fails repeatedly',
    (SELECT id FROM categories WHERE name = 'Network'),
    (SELECT id FROM users WHERE email = 'admin@company.com'),
    true
);