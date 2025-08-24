# Ticket Lifecycle Documentation

## Overview

The IT Support Tool implements a comprehensive ticket lifecycle management system that tracks tickets through various states from creation to closure. The system enforces proper state transitions, maintains audit trails, and provides SLA tracking.

## Ticket States

### 1. Open
- **Description**: Initial state when a ticket is created
- **Who can create**: End users, agents, admins
- **Next states**: `assigned`, `in-progress`, `resolved`, `closed`

### 2. Assigned
- **Description**: Ticket has been assigned to a specific agent
- **Who can assign**: Agents, admins
- **Next states**: `in-progress`, `resolved`, `closed`, `open` (unassign)

### 3. In Progress
- **Description**: Agent is actively working on the ticket
- **Who can start work**: Assigned agent only
- **Next states**: `resolved`, `assigned`, `closed`

### 4. Resolved
- **Description**: Issue has been resolved by the agent
- **Who can resolve**: Assigned agent only
- **Next states**: `closed`, `in-progress` (if issue persists)

### 5. Closed
- **Description**: Ticket is completely closed and resolved
- **Who can close**: Requester, assigned agent, admin
- **Next states**: None (can be reopened to `assigned` or `open`)

## State Transition Rules

```mermaid
stateDiagram-v2
    [*] --> Open : Create Ticket
    
    Open --> Assigned : Assign Agent
    Open --> InProgress : Start Work (auto-assign)
    Open --> Resolved : Quick Resolve
    Open --> Closed : Close Without Work
    
    Assigned --> InProgress : Start Work
    Assigned --> Resolved : Quick Resolve
    Assigned --> Closed : Close
    Assigned --> Open : Unassign
    
    InProgress --> Resolved : Mark Resolved
    InProgress --> Assigned : Pause Work
    InProgress --> Closed : Close
    
    Resolved --> Closed : Confirm Resolution
    Resolved --> InProgress : Reopen (Issue Persists)
    
    Closed --> Assigned : Reopen (if agent assigned)
    Closed --> Open : Reopen (if no agent)
```

## API Endpoints

### Ticket Creation
```http
POST /api/tickets
Authorization: Bearer <token>
Content-Type: application/json

{
  "subject": "Cannot access email",
  "description": "User unable to access Outlook since this morning",
  "categoryId": "uuid",
  "priority": "high",
  "requesterId": "uuid"
}
```

### Ticket Assignment
```http
POST /api/tickets/{id}/assign
Authorization: Bearer <token>
Content-Type: application/json

{
  "agentId": "uuid",
  "assignedBy": "uuid"
}
```

### Start Work
```http
POST /api/tickets/{id}/start-work
Authorization: Bearer <token>
Content-Type: application/json

{
  "agentId": "uuid"
}
```

### Resolve Ticket
```http
POST /api/tickets/{id}/resolve
Authorization: Bearer <token>
Content-Type: application/json

{
  "agentId": "uuid",
  "resolutionComment": "Issue resolved by restarting email service"
}
```

### Close Ticket
```http
POST /api/tickets/{id}/close
Authorization: Bearer <token>
Content-Type: application/json

{
  "userId": "uuid",
  "closeComment": "Confirmed working, thank you!"
}
```

### Reopen Ticket
```http
POST /api/tickets/{id}/reopen
Authorization: Bearer <token>
Content-Type: application/json

{
  "userId": "uuid",
  "reopenComment": "Issue has returned"
}
```

## Business Rules

### Assignment Rules
- Only agents can be assigned to tickets
- Tickets can be assigned from `open` state
- Assigned tickets automatically move to `assigned` state
- Agents can only start work on tickets assigned to them

### Resolution Rules
- Only assigned agents can resolve tickets
- Resolution automatically sets `resolvedAt` timestamp
- Optional resolution comment can be provided
- Resolved tickets can be reopened if issue persists

### Closure Rules
- Tickets can be closed by:
  - The original requester
  - The assigned agent
  - Any admin user
- Closed tickets set `closedAt` timestamp
- Closed tickets can be reopened by authorized users

### Reopening Rules
- Only `resolved` or `closed` tickets can be reopened
- Reopened tickets return to `assigned` if they have an agent
- Reopened tickets return to `open` if no agent is assigned
- Reopening clears `resolvedAt` and `closedAt` timestamps

## SLA Management

### SLA Policies
- Each priority level has an associated SLA policy
- SLA policies define response and resolution time requirements
- SLA due dates are automatically calculated when tickets are created

### SLA Status Tracking
- **On Track**: Plenty of time remaining
- **At Risk**: Less than 2 hours remaining
- **Breached**: Past due date
- **Met**: Resolved within SLA timeframe

### SLA Calculations
```javascript
// Response time: Time to first agent response
// Resolution time: Time to mark ticket as resolved
const slaDueDate = new Date(createdAt);
slaDueDate.setHours(slaDueDate.getHours() + slaPolicy.resolutionTimeHours);
```

## Audit Trail

### Tracked Events
- Ticket creation
- Status changes
- Assignment changes
- Comments added
- Field modifications

### Audit Log Structure
```json
{
  "id": "uuid",
  "ticketId": "uuid",
  "userId": "uuid",
  "action": "assigned",
  "fieldName": "status",
  "oldValue": "open",
  "newValue": "assigned",
  "createdAt": "2024-01-15T10:30:00Z"
}
```

## Comments System

### Comment Types
- **Public Comments**: Visible to requester and agents
- **Internal Notes**: Only visible to agents and admins

### First Response Tracking
- First non-internal comment from an agent sets `firstResponseAt`
- Used for response time SLA calculations

## Permissions

### End Users
- Create tickets
- View their own tickets
- Add public comments to their tickets
- Close their own tickets
- Reopen their own tickets

### Agents
- View all tickets
- Assign tickets to themselves or other agents
- Start work on assigned tickets
- Resolve assigned tickets
- Add public and internal comments
- Close any ticket
- Reopen any ticket

### Admins
- All agent permissions
- Assign tickets to any agent
- Modify any ticket
- Access all analytics and reports

## Error Handling

### Common Errors
- **Invalid State Transition**: Attempting to move to an invalid state
- **Permission Denied**: User lacks permission for the action
- **Ticket Not Found**: Invalid ticket ID
- **Agent Not Found**: Invalid agent ID for assignment
- **Validation Errors**: Missing or invalid required fields

### Error Response Format
```json
{
  "error": "Failed to assign ticket",
  "message": "Cannot assign ticket from status: closed"
}
```

## Analytics and Reporting

### Available Metrics
- Total tickets by status
- SLA compliance rates
- Average resolution times
- Agent performance metrics
- Category distribution

### SLA Statistics Endpoint
```http
GET /api/tickets/analytics/sla-stats?dateRange=30
```

Response:
```json
{
  "success": true,
  "data": {
    "totalTickets": 150,
    "ticketsWithSLA": 145,
    "slaMet": 130,
    "slaBreached": 15,
    "slaComplianceRate": "89.66",
    "avgResolutionHours": "4.25"
  }
}
```