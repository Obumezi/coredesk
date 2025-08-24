# IT Support Tool – Design

## 1. System Architecture
- **Frontend:** React (ticket dashboard, KB, reporting).
- **Backend:** Node.js/Express (API & business logic).
- **Database:** PostgreSQL (tickets, users, SLA).
- **Kiro:** Automation & agent intelligence layer.
- **Integrations:** AD, Office 365, Slack/Teams.

---

## 2. Data Model
### Ticket
- id  
- subject  
- description  
- category (hardware/software/network/access)  
- priority (low/medium/high/urgent)  
- status (open/assigned/in-progress/resolved/closed)  
- assigned_to (agent/team)  
- sla_due_date  
- created_at, updated_at  

### User
- id  
- name  
- email  
- role (end-user, agent, admin)  
- department  

### Knowledge Base Article
- id  
- title  
- category  
- content  
- created_by  

---

## 3. Ticket Lifecycle
1. **Created** (via email, web, chat).  
2. **Auto-triaged by Kiro** (category + assignment).  
3. **Agent works** (with Kiro suggestions).  
4. **Resolved/Closed** (auto-notify user).  
5. **SLA & metrics logged**.  

---

## 4. Kiro Integration
- **Agent Hooks**
  - Password Reset Handler.  
  - Auto-triage → route “VPN issues” to Networking.  
  - SLA breach escalation.  

- **Agent Steering**
  - Natural language queries:  
    - “Show me all high-priority tickets in networking.”  
    - “Draft a reply for this user.”  

---

## 5. User Experience
- **End User:** Simple form/chat/email to log issue.  
- **Agent:** Dashboard to view/resolve tickets with Kiro’s assistance.  
- **Admin:** Reporting + SLA insights.  

---

## 6. Security
- Role-based access (end-user, agent, admin).  
- Secure API authentication.  
- Audit logs for ticket changes.  
