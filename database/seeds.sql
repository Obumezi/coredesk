-- IT Support Tool - Sample Data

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