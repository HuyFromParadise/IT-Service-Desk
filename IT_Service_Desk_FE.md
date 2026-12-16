# IT Service Desk & Ticket Management System
# UI/UX Design Specification

**Document Type:** Frontend UI/UX Functional Specification  
**Project:** IT Service Desk & Ticket Management System  
**Frontend:** Next.js, TypeScript, Tailwind CSS  
**User Roles:** ADMIN, MANAGER, AGENT, EMPLOYEE  
**Version:** 1.0

---

# 1. UI/UX Design Overview

## 1.1. Project Purpose

The IT Service Desk & Ticket Management System is an internal company platform that allows employees to report IT problems and enables IT support teams to manage, assign, prioritize, track, and resolve support tickets.

The system provides different interfaces depending on the authenticated user's role.

The UI must be designed to support:
- Efficient ticket creation and management.
- Clear ticket status and priority visibility.
- Effective communication between employees and IT agents.
- Department-level ticket management.
- SLA monitoring and overdue ticket tracking.
- Real-time notifications.
- Operational dashboards and reporting.
- Secure, role-based navigation and actions.

## 1.2. User Roles

| Role | Description | Main Responsibility |
|---|---|---|
| ADMIN | System administrator | Manage users, roles, departments, categories, SLA policies, and system configuration |
| MANAGER | IT department manager | Manage department tickets, assign agents, monitor workloads, and oversee SLA performance |
| AGENT | IT support staff | Handle assigned tickets, communicate with employees, troubleshoot, and resolve problems |
| EMPLOYEE | Company employee | Submit IT support requests, track progress, communicate with agents, and provide feedback |

## 1.3. Design Principles

1. **Role-oriented experience:** Each role sees only relevant navigation, data, and actions.
2. **Information hierarchy:** Important information such as critical tickets, overdue SLAs, and pending actions must be immediately visible.
3. **Operational efficiency:** Common actions should require minimal clicks.
4. **Consistency:** Reuse common components, layouts, buttons, tables, and forms.
5. **Responsive design:** Support desktop, tablet, and mobile screens.
6. **Accessibility:** Provide keyboard navigation, readable contrast, labels, and clear focus states.
7. **Data clarity:** Use consistent status badges, priority indicators, timestamps, and empty states.

---

# 2. Global Application Layout

All authenticated roles should share a consistent application layout.

## 2.1. Main Layout Structure

The application consists of:

- Left sidebar navigation.
- Top navigation header.
- Main content area.
- Breadcrumb navigation.
- Page title and description.
- Page-specific actions.
- Notification panel.
- User profile menu.

### Sidebar

The sidebar should contain:

- Company logo and application name.
- Role-specific navigation menu.
- Active navigation indicator.
- Collapsible menu.
- User role indicator.
- Logout action.

### Top Header

Display:

- Sidebar toggle.
- Breadcrumb.
- Global search (where permitted).
- Notification bell with unread count.
- User avatar.
- User full name.
- User role.
- Profile dropdown.

### User Profile Dropdown

Options:
- My Profile.
- Account Settings.
- Change Password.
- Logout.

## 2.2. Global UI Components

The following components should be reusable throughout the application.

| Component | Display Content |
|---|---|
| PageHeader | Page title, description, breadcrumbs, primary action |
| StatCard | Metric title, value, icon, trend or comparison |
| DataTable | Columns, sorting, pagination, row actions |
| SearchInput | Keyword search |
| FilterPanel | Status, priority, department, date, and other filters |
| StatusBadge | Ticket status |
| PriorityBadge | Ticket priority |
| SlaBadge | On Track, At Risk, Breached |
| UserAvatar | User image or initials |
| EmptyState | Illustration, message, suggested action |
| LoadingState | Skeleton loading indicators |
| ErrorState | Error message and retry action |
| ConfirmationDialog | Confirmation before destructive or sensitive actions |
| NotificationDropdown | Recent notifications and unread count |
| Pagination | Current page, page size, total records |
| DateRangePicker | Start date and end date |
| FileUploader | File selection, upload progress, file validation |
| CommentInput | Comment editor and attachment option |

---

# 3. ADMIN UI DESIGN

## 3.1. Admin Responsibilities

The ADMIN is responsible for managing the entire application and organizational configuration.

The admin interface focuses on:
- System-wide overview.
- User and role management.
- Department management.
- Ticket category management.
- SLA policy management.
- Audit logs.
- System configuration.

## 3.2. Admin Sidebar Navigation

| Menu | Submenu |
|---|---|
| Dashboard | Overview |
| User Management | All Users, Create User |
| Role Management | Roles, Permissions |
| Departments | Department List, Create Department |
| Ticket Management | All Tickets |
| Ticket Categories | Category List |
| SLA Management | SLA Policies, SLA Performance |
| Notifications | Notification Center |
| Audit Logs | Activity Logs |
| Settings | General Settings, Account Settings |

## 3.3. Admin Screen Specifications

### ADM-01: Admin Dashboard

**Purpose:** Provide a system-wide overview of IT support operations.

**Page Header**
- Title: Admin Dashboard.
- Description: Overview of system activity and service desk performance.
- Date range selector.
- Refresh action.
- Export report action.

**Summary Cards**

Display:

1. Total Users.
2. Active Users.
3. Total Departments.
4. Total Tickets.
5. Open Tickets.
6. Resolved Tickets.
7. Overdue Tickets.
8. SLA Compliance Rate.

**Charts**

- Ticket Volume Over Time.
  - Daily, weekly, monthly.
  - Number of created tickets.
  - Number of resolved tickets.

- Tickets by Status.
  - New.
  - Open.
  - In Progress.
  - Waiting for Employee.
  - Resolved.
  - Closed.
  - Reopened.

- Tickets by Priority.
  - Low.
  - Medium.
  - High.
  - Critical.

- Tickets by Department.
  - Department name.
  - Total tickets.
  - Open tickets.
  - Resolved tickets.

**Recent Activities Table**

Columns:
- User.
- Action.
- Entity.
- Description.
- Date and Time.

**Critical Alerts Panel**

Display:
- Critical tickets.
- Tickets with breached SLA.
- Tickets with unassigned agents.
- Recently failed system operations, if available.

**Quick Actions**
- Create User.
- Create Department.
- View All Tickets.
- Configure SLA Policy.

### ADM-02: User Management

**Purpose:** Manage all users in the system.

**Page Header**
- Title: User Management.
- Description: Manage employees, IT agents, managers, and administrators.
- Button: Create User.

**Summary Cards**
- Total Users.
- Active Users.
- Inactive Users.
- Administrators.
- Managers.
- Agents.
- Employees.

**Search and Filters**
- Search by name or email.
- Filter by role.
- Filter by department.
- Filter by account status.
- Filter by creation date.

**Users Table**

Columns:
- User Avatar.
- Full Name.
- Email.
- Employee Code.
- Department.
- Role(s).
- Account Status.
- Created Date.
- Last Login.
- Actions.

**Row Actions**
- View Details.
- Edit User.
- Change Role.
- Change Department.
- Activate Account.
- Deactivate Account.

**Create User Form**

Fields:
- Full Name.
- Email.
- Employee Code.
- Phone Number.
- Department.
- Role(s).
- Account Status.
- Temporary Password or Invitation Method.

**User Detail Screen**

Display:
- Personal Information.
- Account Information.
- Assigned Roles.
- Department.
- Account Status.
- Last Login.
- Created Date.
- Updated Date.
- Recent Activity.

### ADM-03: Role and Permission Management

**Purpose:** Manage application roles and permissions.

**Role List**

Columns:
- Role Name.
- Description.
- Number of Assigned Users.
- Created Date.
- Actions.

**Default Roles**
- ADMIN.
- MANAGER.
- AGENT.
- EMPLOYEE.

**Role Detail Screen**

Display:
- Role Name.
- Description.
- Assigned Users.
- Permission List.

**Permission Groups**
- User Management.
- Department Management.
- Ticket Management.
- Ticket Assignment.
- Ticket Status Management.
- Comment Management.
- Attachment Management.
- SLA Management.
- Dashboard Access.
- Audit Log Access.
- System Settings.

**Actions**
- Create Role (if custom roles are supported).
- Edit Role.
- Assign Permissions.
- View Users.

Important: Prevent accidental removal of the last administrator's access. Do not allow permission changes to bypass server-side authorization.

### ADM-04: Department Management

**Purpose:** Manage company departments.

**Department Table**

Columns:
- Department Name.
- Department Code.
- Description.
- Manager.
- Number of Members.
- Number of Agents.
- Active Tickets.
- Status.
- Actions.

**Create Department Form**
- Department Name.
- Department Code.
- Description.
- Department Manager.
- Status.

**Department Detail Screen**

Display:
- Department Information.
- Department Manager.
- Total Members.
- Total Agents.
- Active Tickets.
- Resolved Tickets.
- Department Member List.
- Recent Department Tickets.

**Actions**
- Create Department.
- Edit Department.
- Activate/Deactivate Department.
- View Members.
- View Department Tickets.

### ADM-05: Global Ticket Management

**Purpose:** Allow administrators to monitor all tickets across the organization.

**Summary Cards**
- Total Tickets.
- New Tickets.
- In Progress.
- Waiting for Employee.
- Resolved.
- Closed.
- Overdue.

**Filter Panel**
- Ticket Number.
- Keyword.
- Department.
- Category.
- Priority.
- Status.
- Assigned Agent.
- Created By.
- SLA Status.
- Creation Date.

**Ticket Table**

Columns:
- Ticket Number.
- Subject.
- Category.
- Department.
- Created By.
- Assigned Agent.
- Priority.
- Status.
- SLA Status.
- Created At.
- Updated At.
- Actions.

**Actions**
- View Ticket.
- View History.
- View Department.
- Monitor Ticket.

Administrators should not automatically bypass normal ticket workflow rules. Exceptional administrative operations should be separately authorized and audited.

### ADM-06: Ticket Category Management

**Purpose:** Manage ticket categories.

Example categories:
- Hardware.
- Software.
- Network.
- Account and Access.
- Email.
- Printer.
- Security.
- Other.

**Category Table**

Columns:
- Category Name.
- Description.
- Number of Tickets.
- Status.
- Created Date.
- Actions.

**Create/Edit Category Form**
- Category Name.
- Description.
- Status.

**Actions**
- Create Category.
- Edit Category.
- Activate/Deactivate Category.
- View Related Tickets.

Prevent deactivation or deletion from breaking historical ticket records.

### ADM-07: SLA Management

**Purpose:** Configure service-level policies.

**SLA Policy Table**

Columns:
- Policy Name.
- Priority.
- First Response Time.
- Resolution Time.
- Business Hours Policy.
- Status.
- Created Date.
- Actions.

**Create SLA Policy Form**

Fields:
- Policy Name.
- Description.
- Priority.
- First Response Time.
- Resolution Time.
- Calendar Type.
- Business Hours.
- Working Days.
- Holiday Calendar.
- Active Status.

**SLA Performance Screen**

Summary Cards:
- Total SLA Records.
- SLA Met.
- SLA Breached.
- Response SLA Compliance.
- Resolution SLA Compliance.

Charts:
- SLA Compliance by Priority.
- SLA Compliance by Department.
- SLA Breaches Over Time.

Table:
- Ticket Number.
- Priority.
- Department.
- Assigned Agent.
- Response Deadline.
- Resolution Deadline.
- SLA Status.

### ADM-08: Audit Logs

**Purpose:** Track important system activities.

**Filters**
- User.
- Action Type.
- Entity Type.
- Entity ID.
- Date Range.

**Audit Log Table**

Columns:
- Timestamp.
- User.
- Action.
- Entity Type.
- Entity ID.
- Description.
- IP Address.

**Audit Detail Drawer**

Display:
- User Information.
- Action Description.
- Previous Values.
- New Values.
- Timestamp.
- IP Address.
- Related Entity.

Audit logs should be read-only from the normal administration UI.

### ADM-09: System Settings

**Sections**

1. General Settings.
   - Application Name.
   - Company Name.
   - Logo.
   - Default Timezone.
   - Default Language.

2. Ticket Settings.
   - Ticket Number Prefix.
   - Default Priority.
   - Default Category.
   - Ticket Reopening Rules.

3. Notification Settings.
   - Email Notifications.
   - In-App Notifications.
   - Notification Templates.

4. Security Settings.
   - Access Token Configuration.
   - Session Policies.
   - Password Policy.
   - Account Lockout Policy.

Sensitive infrastructure secrets must not be displayed in the frontend.

---

# 4. MANAGER UI DESIGN

## 4.1. Manager Responsibilities

The MANAGER is responsible for supervising an IT department and ensuring tickets are handled efficiently.

The interface focuses on:
- Department-level operations.
- Ticket assignment.
- Agent workload.
- Ticket prioritization.
- SLA monitoring.
- Department performance.

A manager should only see data from departments they are authorized to manage.

## 4.2. Manager Sidebar Navigation

| Menu | Submenu |
|---|---|
| Dashboard | Department Overview |
| Ticket Management | All Tickets, Unassigned Tickets, Overdue Tickets |
| Assignment Management | Assign Tickets, Assignment History |
| Agent Management | Agent List, Agent Workload |
| SLA Monitoring | SLA Overview, Breached Tickets |
| Reports | Department Reports |
| Notifications | Notification Center |
| Profile | My Profile, Settings |

## 4.3. Manager Screen Specifications

### MGR-01: Manager Dashboard

**Purpose:** Display the operational status of the manager's department.

**Page Header**
- Department name.
- Dashboard title.
- Date range.
- Export Report button.

**Summary Cards**
1. Total Department Tickets.
2. New Tickets.
3. Unassigned Tickets.
4. In Progress Tickets.
5. Waiting for Employee.
6. Resolved Tickets.
7. Overdue Tickets.
8. SLA Compliance Rate.

**Charts**

- Tickets by Status.
- Tickets by Priority.
- Ticket Volume Over Time.
- Agent Workload Distribution.
- Average Resolution Time.
- SLA Performance.

**Unassigned Tickets Table**

Columns:
- Ticket Number.
- Subject.
- Priority.
- Category.
- Created By.
- Created At.
- SLA Deadline.
- Action: Assign.

**Overdue Tickets Table**

Columns:
- Ticket Number.
- Subject.
- Priority.
- Assigned Agent.
- SLA Deadline.
- Time Overdue.
- Action: View.

**Agent Performance Panel**

Display:
- Agent Name.
- Assigned Tickets.
- In Progress Tickets.
- Resolved Tickets.
- Overdue Tickets.
- Average Resolution Time.

### MGR-02: Department Ticket Management

**Purpose:** Manage all tickets belonging to the manager's department.

**Summary Cards**
- Total Tickets.
- New.
- Unassigned.
- In Progress.
- Waiting for Employee.
- Resolved.
- Closed.
- Overdue.

**Filters**
- Ticket Number.
- Keyword.
- Status.
- Priority.
- Category.
- Assigned Agent.
- Created By.
- SLA Status.
- Date Range.

**Ticket Table**

Columns:
- Ticket Number.
- Subject.
- Category.
- Priority.
- Status.
- Created By.
- Assigned Agent.
- SLA Status.
- Created At.
- Updated At.
- Actions.

**Actions**
- View Details.
- Assign Agent.
- Reassign Agent.
- Change Priority.
- View History.

### MGR-03: Ticket Assignment

**Purpose:** Assign tickets to appropriate IT agents.

**Screen Sections**

1. Ticket Information.
   - Ticket Number.
   - Subject.
   - Description.
   - Category.
   - Priority.
   - Created By.
   - Department.
   - Current Status.

2. Agent Selection.
   - Agent Name.
   - Employee Code.
   - Skills or supported categories.
   - Current Active Tickets.
   - Current Workload.
   - Availability/Account Status.

3. Assignment Information.
   - Selected Agent.
   - Assignment Note.
   - Assignment Confirmation.

**Actions**
- Assign Ticket.
- Reassign Ticket.
- Cancel.

**Business Rules**
- Only active agents can be selected.
- Only authorized department agents can be assigned.
- Display workload information before assignment.
- Warn when an agent has a high workload.
- Prevent conflicting concurrent assignments.
- Record assignment history.

### MGR-04: Agent Management

**Purpose:** Monitor agents within the department.

**Agent Table**

Columns:
- Avatar.
- Agent Name.
- Email.
- Employee Code.
- Account Status.
- Assigned Tickets.
- In Progress Tickets.
- Resolved Tickets.
- Overdue Tickets.
- Actions.

**Agent Detail Screen**

Display:
- Personal Information.
- Department.
- Account Status.
- Current Assigned Tickets.
- Active Workload.
- Recently Resolved Tickets.
- Performance Statistics.
- SLA Compliance.

**Actions**
- View Assigned Tickets.
- View Agent Performance.
- Assign Ticket.

### MGR-05: Agent Workload

**Purpose:** Visualize how work is distributed among agents.

Display:
- Total active tickets per agent.
- Tickets grouped by priority.
- Tickets grouped by status.
- Overdue tickets per agent.
- Average resolution time.

Provide:
- Agent filter.
- Date range.
- Workload chart.
- Agent comparison table.

### MGR-06: SLA Monitoring

**Summary Cards**
- SLA On Track.
- SLA At Risk.
- SLA Breached.
- Response SLA Breaches.
- Resolution SLA Breaches.

**Ticket Table**

Columns:
- Ticket Number.
- Subject.
- Priority.
- Assigned Agent.
- Response Deadline.
- Resolution Deadline.
- Time Remaining.
- SLA Status.

**Filters**
- Priority.
- Agent.
- SLA Status.
- Deadline Range.

**Actions**
- View Ticket.
- Reassign Ticket.
- Notify Agent.

### MGR-07: Department Reports

Report types:
- Ticket Volume Report.
- Ticket Resolution Report.
- Agent Performance Report.
- SLA Compliance Report.
- Ticket Priority Report.

Filters:
- Date Range.
- Agent.
- Category.
- Priority.

Display:
- KPI Cards.
- Charts.
- Detailed Data Table.
- Export CSV/Excel.

### MGR-08: Assignment History

Display all ticket assignment changes in the manager's department.

Columns:
- Ticket Number.
- Previous Agent.
- New Agent.
- Assigned By.
- Assignment Note.
- Assignment Date.

Filters:
- Ticket Number.
- Agent.
- Assigned By.
- Date Range.

---

# 5. AGENT UI DESIGN

## 5.1. Agent Responsibilities

The AGENT is responsible for handling tickets assigned to them.

The interface focuses on:
- Assigned ticket visibility.
- Prioritization.
- Troubleshooting.
- Employee communication.
- Status updates.
- Resolution management.

Agents should not see or modify tickets assigned to other agents unless explicitly authorized.

## 5.2. Agent Sidebar Navigation

| Menu | Submenu |
|---|---|
| Dashboard | My Overview |
| My Tickets | All Assigned, New, In Progress |
| Ticket Queue | Waiting for Employee, Reopened |
| Notifications | Notification Center |
| Profile | My Profile, Settings |

## 5.3. Agent Screen Specifications

### AGT-01: Agent Dashboard

**Purpose:** Help agents understand their current workload and pending tasks.

**Page Header**
- Welcome message.
- Agent Name.
- Current Date.
- Refresh action.

**Summary Cards**
1. My Assigned Tickets.
2. New Assigned Tickets.
3. In Progress.
4. Waiting for Employee.
5. Resolved Today.
6. Overdue Tickets.

**Charts**

- My Tickets by Status.
- My Tickets by Priority.
- Weekly Ticket Resolution Trend.

**My Pending Tasks Table**

Columns:
- Ticket Number.
- Subject.
- Priority.
- Status.
- Assigned Date.
- SLA Deadline.
- Time Remaining.
- Actions.

**Important Alerts**
- Critical tickets assigned to me.
- SLA approaching deadline.
- SLA breached.
- New employee replies.
- Reopened tickets.

**Quick Actions**
- View My Tickets.
- Open Critical Tickets.
- View Notifications.

### AGT-02: My Assigned Tickets

**Purpose:** Display all tickets assigned to the current agent.

**Summary Cards**
- Total Assigned.
- New.
- In Progress.
- Waiting for Employee.
- Resolved.
- Overdue.

**Filters**
- Ticket Number.
- Keyword.
- Status.
- Priority.
- Category.
- SLA Status.
- Assigned Date.

**Ticket Table**

Columns:
- Ticket Number.
- Subject.
- Category.
- Priority.
- Status.
- Created By.
- Created At.
- Assigned At.
- SLA Deadline.
- SLA Status.
- Actions.

**Actions**
- View Details.
- Start Working.
- Continue Working.
- Respond to Employee.

### AGT-03: Ticket Detail and Troubleshooting

**Purpose:** Provide a complete workspace for handling a ticket.

This is one of the most important screens in the entire application.

**Page Header**
- Ticket Number.
- Ticket Subject.
- Priority Badge.
- Status Badge.
- SLA Badge.
- Back to My Tickets.

**Section 1: Ticket Information**

Display:
- Ticket Number.
- Subject.
- Description.
- Category.
- Priority.
- Created By.
- Employee Email.
- Department.
- Created At.
- Last Updated At.

**Section 2: Assignment Information**

Display:
- Assigned Agent.
- Assigned By.
- Assigned Date.
- Assignment Note.

**Section 3: SLA Information**

Display:
- First Response Deadline.
- First Response Status.
- Resolution Deadline.
- Resolution Status.
- Remaining Time.
- Breach Information.

**Section 4: Attachments**

Display:
- File Name.
- File Type.
- File Size.
- Uploaded By.
- Uploaded Date.
- Download Action.

**Section 5: Communication**

Display:
- Employee Comments.
- Agent Replies.
- Author Avatar.
- Author Name.
- Timestamp.
- Edited Indicator.

**Section 6: Ticket History Timeline**

Display:
- Ticket Created.
- Agent Assigned.
- Priority Changed.
- Status Changed.
- Comment Added.
- Ticket Reopened.
- Ticket Resolved.

**Section 7: Agent Actions**

Buttons:
- Start Working.
- Change Status.
- Reply to Employee.
- Request More Information.
- Upload Attachment.
- Resolve Ticket.

**Resolution Form**

When resolving a ticket, display:
- Resolution Summary.
- Resolution Details.
- Root Cause (optional or category-dependent).
- Resolution Attachments.
- Confirm Resolution.

### AGT-04: Ticket Queue

**Purpose:** Organize tickets by their current workflow status.

Tabs:
- New Assigned.
- In Progress.
- Waiting for Employee.
- Reopened.

Each tab displays:
- Ticket Number.
- Subject.
- Priority.
- Assigned Date.
- SLA Deadline.
- Current Status.

Allow filtering and sorting by priority and SLA urgency.

### AGT-05: Notifications

Display:
- Notification Title.
- Message.
- Related Ticket Number.
- Notification Type.
- Received Date.
- Read/Unread Status.

Notification examples:
- New ticket assigned.
- Employee replied.
- Ticket reopened.
- SLA approaching deadline.
- Ticket SLA breached.

Actions:
- Open Related Ticket.
- Mark as Read.
- Mark All as Read.

### AGT-06: Agent Profile

Display:
- Avatar.
- Full Name.
- Email.
- Employee Code.
- Department.
- Role.
- Account Status.
- Assigned Ticket Statistics.

Allow:
- Update Profile Information.
- Change Password.
- Update Avatar.

Role and department changes must remain administrator-controlled.

---

# 6. EMPLOYEE UI DESIGN

## 6.1. Employee Responsibilities

The EMPLOYEE uses the application to report technical problems and track their resolution.

The interface should be simple and easy to understand, even for users without technical knowledge.

The employee interface focuses on:
- Submitting IT support requests.
- Tracking ticket progress.
- Communicating with agents.
- Uploading supporting files.
- Reviewing resolved tickets.
- Providing feedback.

## 6.2. Employee Sidebar Navigation

| Menu | Submenu |
|---|---|
| Dashboard | My Overview |
| My Requests | All Requests, Open, In Progress, Resolved |
| Create Ticket | New Support Request |
| Notifications | Notification Center |
| Profile | My Profile, Settings |

## 6.3. Employee Screen Specifications

### EMP-01: Employee Dashboard

**Purpose:** Help employees quickly create requests and track existing problems.

**Page Header**
- Welcome Message.
- Employee Name.
- Current Date.
- Create New Ticket button.

**Summary Cards**
1. Total My Tickets.
2. New Tickets.
3. In Progress.
4. Waiting for My Response.
5. Resolved.
6. Closed.

**My Recent Tickets Table**

Columns:
- Ticket Number.
- Subject.
- Category.
- Priority.
- Status.
- Assigned Agent.
- Created Date.
- Last Updated.
- Actions.

**Recent Activity Panel**

Display:
- New comments.
- Status changes.
- Agent assignments.
- Resolution updates.

**Helpful Information Panel**
- How to create a support ticket.
- How to respond to IT agents.
- How to track ticket progress.
- IT support guidelines.

### EMP-02: Create Support Ticket

**Purpose:** Allow employees to report technical problems.

The form should be simple, with clear instructions and validation.

**Section 1: Basic Information**

Fields:
- Subject.
- Category.
- Priority.
- Description.

**Section 2: Problem Details**

Fields:
- Affected Device or Asset (optional).
- Operating System (optional).
- Location (optional).
- When Did the Problem Start?
- Number of Affected Users (optional).

**Section 3: Attachments**

Allow:
- Screenshot.
- Error Message Image.
- Log File.
- Supporting Document.

Display:
- File Name.
- File Size.
- Upload Progress.
- Remove File.

**Section 4: Review**

Display:
- Subject.
- Category.
- Priority.
- Description.
- Attachment List.

**Actions**
- Submit Ticket.
- Save Draft (if supported).
- Cancel.

**After Submission**

Display a success screen containing:
- Success Message.
- Generated Ticket Number.
- Ticket Subject.
- Submission Date.
- Current Status.
- View Ticket Details button.

### EMP-03: My Requests

**Purpose:** Allow employees to track all submitted tickets.

**Summary Cards**
- Total Requests.
- New.
- Open.
- In Progress.
- Waiting for My Response.
- Resolved.
- Closed.

**Search and Filters**
- Ticket Number.
- Subject.
- Category.
- Status.
- Priority.
- Creation Date.

**Ticket Table**

Columns:
- Ticket Number.
- Subject.
- Category.
- Priority.
- Status.
- Assigned Agent.
- Created Date.
- Last Updated.
- Actions.

**Actions**
- View Details.
- Add Comment.
- Respond to Agent.
- View History.

### EMP-04: Employee Ticket Detail

**Purpose:** Allow employees to understand ticket progress and communicate with IT agents.

**Page Header**
- Ticket Number.
- Subject.
- Priority.
- Status.
- Creation Date.

**Section 1: Problem Information**

Display:
- Subject.
- Description.
- Category.
- Priority.
- Submitted Date.
- Attachments.

**Section 2: Assignment Information**

Display:
- Assigned Agent Name.
- Agent Avatar.
- Department.
- Assignment Date.

If the ticket is unassigned, display:
"Your request is waiting to be assigned to an IT support agent."

**Section 3: Ticket Progress**

Display a progress timeline:
1. Request Submitted.
2. Request Assigned.
3. Agent Working.
4. Waiting for Employee (when applicable).
5. Resolved.
6. Closed.

**Section 4: Conversation**

Display:
- Agent Messages.
- Employee Replies.
- Author Information.
- Message Timestamp.
- Attachments.

**Section 5: Employee Actions**

Depending on the ticket status:
- Add Comment.
- Reply to Agent.
- Upload Attachment.
- Confirm Resolution.
- Reopen Ticket.
- Close Ticket.

**Resolution Feedback**

After resolution, optionally display:
- Was your issue resolved?
- Satisfaction Rating (1–5 stars).
- Feedback Comment.
- Submit Feedback.

Only display actions permitted by the ticket workflow and company policy.

### EMP-05: Notifications

Display:
- Notification Title.
- Message.
- Related Ticket.
- Date and Time.
- Read/Unread Status.

Notification examples:
- Ticket successfully created.
- Your ticket has been assigned.
- Agent has replied.
- Additional information requested.
- Ticket has been resolved.
- Ticket has been closed.

Actions:
- Open Ticket.
- Mark as Read.
- Mark All as Read.

### EMP-06: Employee Profile

Display:
- Avatar.
- Full Name.
- Email.
- Employee Code.
- Department.
- Account Role.
- Account Status.

Allow:
- Update Full Name.
- Update Phone Number.
- Update Avatar.
- Change Password.

Department, employee code, and role should not be editable by employees.

---

# 7. Authentication Screens

These screens are shared across all roles.

## AUTH-01: Login

Fields:
- Email.
- Password.
- Remember Me (optional).
- Show/Hide Password.

Actions:
- Sign In.
- Forgot Password.

Display:
- Company Logo.
- Application Name.
- Welcome Message.
- Validation Errors.
- Authentication Errors.

After login:
- ADMIN → Admin Dashboard.
- MANAGER → Manager Dashboard.
- AGENT → Agent Dashboard.
- EMPLOYEE → Employee Dashboard.

If a user has multiple roles, provide an explicit active-role selection or use a defined default-role policy.

## AUTH-02: Register

Fields:
- Full Name.
- Company Email.
- Employee Code (if required).
- Password.
- Confirm Password.

Only create employee accounts through public registration. Privileged roles should be assigned through an authorized administrative process.

## AUTH-03: Forgot Password

Fields:
- Registered Email.

Actions:
- Send Reset Link.
- Return to Login.

## AUTH-04: Reset Password

Fields:
- New Password.
- Confirm Password.

Actions:
- Reset Password.
- Return to Login.

## AUTH-05: Access Denied

Display:
- 403 Forbidden.
- Explanation that the user does not have permission.
- Return to Dashboard.

## AUTH-06: Not Found

Display:
- 404 Not Found.
- Requested page does not exist.
- Return to Dashboard.

---

# 8. Screen Inventory Summary

The following is the planned UI screen inventory.

| ID | Screen | Role |
|---|---|---|
| AUTH-01 | Login | All |
| AUTH-02 | Register | All / public |
| AUTH-03 | Forgot Password | All |
| AUTH-04 | Reset Password | All |
| AUTH-05 | Access Denied | All |
| AUTH-06 | Not Found | All |
| ADM-01 | Admin Dashboard | ADMIN |
| ADM-02 | User Management | ADMIN |
| ADM-03 | Role & Permission Management | ADMIN |
| ADM-04 | Department Management | ADMIN |
| ADM-05 | Global Ticket Management | ADMIN |
| ADM-06 | Ticket Category Management | ADMIN |
| ADM-07 | SLA Management | ADMIN |
| ADM-08 | Audit Logs | ADMIN |
| ADM-09 | System Settings | ADMIN |
| MGR-01 | Manager Dashboard | MANAGER |
| MGR-02 | Department Ticket Management | MANAGER |
| MGR-03 | Ticket Assignment | MANAGER |
| MGR-04 | Agent Management | MANAGER |
| MGR-05 | Agent Workload | MANAGER |
| MGR-06 | SLA Monitoring | MANAGER |
| MGR-07 | Department Reports | MANAGER |
| MGR-08 | Assignment History | MANAGER |
| AGT-01 | Agent Dashboard | AGENT |
| AGT-02 | My Assigned Tickets | AGENT |
| AGT-03 | Ticket Detail & Troubleshooting | AGENT |
| AGT-04 | Ticket Queue | AGENT |
| AGT-05 | Notifications | AGENT |
| AGT-06 | Agent Profile | AGENT |
| EMP-01 | Employee Dashboard | EMPLOYEE |
| EMP-02 | Create Support Ticket | EMPLOYEE |
| EMP-03 | My Requests | EMPLOYEE |
| EMP-04 | Employee Ticket Detail | EMPLOYEE |
| EMP-05 | Notifications | EMPLOYEE |
| EMP-06 | Employee Profile | EMPLOYEE |

**Total: 37 planned screens**, including shared authentication and error screens.

Some screens can reuse the same Next.js page and shared components with different role-based data and actions.

---

# 9. Global UI/UX Production Requirements

## 9.1. Responsive Design

Support the following breakpoints:

| Device | Width | Layout |
|---|---|---|
| Mobile | 320px–639px | Collapsible navigation, stacked cards, responsive tables |
| Tablet | 640px–1023px | Collapsible sidebar, adaptive grids |
| Desktop | 1024px–1439px | Full sidebar, multi-column layout |
| Large Desktop | 1440px+ | Expanded dashboard and data visualization |

Important:
- Tables should support horizontal scrolling or responsive card views.
- Forms should stack vertically on mobile.
- Modals should fit smaller screens.
- Sidebar should become a drawer on mobile.

## 9.2. Ticket Status Colors

Use consistent semantic colors:

| Status | Suggested Color |
|---|---|
| NEW | Blue |
| OPEN | Indigo |
| IN_PROGRESS | Orange |
| WAITING_FOR_EMPLOYEE | Yellow |
| RESOLVED | Green |
| CLOSED | Gray |
| REOPENED | Purple |

## 9.3. Ticket Priority Colors

| Priority | Suggested Color |
|---|---|
| LOW | Gray |
| MEDIUM | Blue |
| HIGH | Orange |
| CRITICAL | Red |

Do not rely on color alone. Always include text labels and, where useful, icons.

## 9.4. SLA Status

| Status | Meaning |
|---|---|
| ON_TRACK | Deadline is not approaching |
| AT_RISK | Deadline is approaching |
| BREACHED | Deadline has passed |

Display remaining time in a readable format, such as:
- 3 hours remaining.
- 25 minutes remaining.
- Overdue by 2 hours.

## 9.5. Form Validation

All forms should include:
- Required field indicators.
- Inline validation messages.
- Maximum and minimum length validation.
- Email format validation.
- File type validation.
- File size validation.
- Loading state during submission.
- Success and error feedback.
- Prevention of duplicate submissions.

Frontend validation improves usability, but all validations must also be enforced by the backend.

## 9.6. Data Table Requirements

All management tables should support:
- Server-side pagination.
- Server-side sorting.
- Search.
- Multiple filters.
- Clear filters.
- Loading skeleton.
- Empty state.
- Error state.
- Row actions.
- Responsive layout.
- Export functionality where authorized.

Preserve filters and pagination when users return from a detail screen where practical.

## 9.7. Notifications

The notification UI should support:
- Real-time updates.
- Unread count.
- Read/unread indicators.
- Notification categories.
- Related ticket navigation.
- Mark as Read.
- Mark All as Read.

Persist notifications in the backend so users can retrieve them after reconnecting.

## 9.8. Accessibility

Implement:
- Semantic HTML.
- Keyboard-accessible navigation.
- Visible focus indicators.
- Accessible form labels.
- Sufficient color contrast.
- Accessible modal dialogs.
- Screen-reader-friendly status indicators.

## 9.9. Security Requirements

- Hide unauthorized navigation items.
- Do not rely on frontend role checks for security.
- Enforce access permissions on every protected backend API.
- Prevent unauthorized ticket access.
- Validate attachment downloads.
- Do not expose refresh tokens or sensitive credentials in UI logs.
- Confirm destructive operations.
- Do not expose internal error traces to users.

---

# 10. Recommended Frontend Implementation Structure

```text
src/
│
├── app/
│   ├── (auth)/
│   │   ├── login/
│   │   ├── register/
│   │   ├── forgot-password/
│   │   └── reset-password/
│   │
│   ├── (dashboard)/
│   │   ├── admin/
│   │   │   ├── dashboard/
│   │   │   ├── users/
│   │   │   ├── roles/
│   │   │   ├── departments/
│   │   │   ├── tickets/
│   │   │   ├── categories/
│   │   │   ├── sla/
│   │   │   ├── audit-logs/
│   │   │   └── settings/
│   │   │
│   │   ├── manager/
│   │   │   ├── dashboard/
│   │   │   ├── tickets/
│   │   │   ├── assignments/
│   │   │   ├── agents/
│   │   │   ├── workload/
│   │   │   ├── sla/
│   │   │   └── reports/
│   │   │
│   │   ├── agent/
│   │   │   ├── dashboard/
│   │   │   ├── my-tickets/
│   │   │   ├── queue/
│   │   │   └── profile/
│   │   │
│   │   ├── employee/
│   │   │   ├── dashboard/
│   │   │   ├── my-requests/
│   │   │   ├── create-ticket/
│   │   │   └── profile/
│   │   │
│   │   └── notifications/
│   │
│   ├── forbidden/
│   └── not-found/
│
├── components/
│   ├── ui/
│   ├── layout/
│   ├── tables/
│   ├── forms/
│   ├── charts/
│   └── shared/
│
├── features/
│   ├── auth/
│   ├── users/
│   ├── roles/
│   ├── departments/
│   ├── tickets/
│   ├── comments/
│   ├── attachments/
│   ├── notifications/
│   ├── sla/
│   ├── dashboard/
│   └── audit/
│
├── lib/
│   ├── axios.ts
│   ├── query-client.ts
│   ├── websocket.ts
│   └── permissions.ts
│
├── stores/
├── hooks/
├── types/
└── constants/
```

---

# 11. Recommended UI Development Priority

Do not implement all 37 screens at once. Build them in a sequence that allows the application to become usable early.

## Milestone 1: Core Application

1. Login.
2. Forgot Password.
3. Shared Dashboard Layout.
4. User Profile.
5. Employee Dashboard.
6. Create Ticket.
7. My Requests.
8. Employee Ticket Detail.

## Milestone 2: IT Support Operations

9. Agent Dashboard.
10. My Assigned Tickets.
11. Ticket Detail and Troubleshooting.
12. Ticket Queue.
13. Ticket Comments.
14. Ticket History.
15. File Attachments.

## Milestone 3: Management

16. Manager Dashboard.
17. Department Ticket Management.
18. Ticket Assignment.
19. Agent Management.
20. Agent Workload.
21. SLA Monitoring.
22. Department Reports.
23. Assignment History.

## Milestone 4: Administration

24. Admin Dashboard.
25. User Management.
26. Role Management.
27. Department Management.
28. Global Ticket Management.
29. Ticket Category Management.
30. SLA Management.
31. Audit Logs.
32. System Settings.

## Milestone 5: Shared Advanced Features

33. Notification Center.
34. Real-time Notifications.
35. Responsive Improvements.
36. Access Denied.
37. Not Found.

---

# 12. Final UI Design Acceptance Criteria

The UI is considered ready for production-oriented development when:

- Every role has an appropriate dashboard.
- Each role sees only authorized navigation and data.
- All screens have clearly defined content and actions.
- Ticket creation and ticket tracking are complete.
- Managers can assign and reassign tickets.
- Agents can manage their assigned tickets.
- Employees can communicate with agents.
- Ticket status and priority are visually consistent.
- SLA information is visible where relevant.
- Notifications update in real time.
- Forms provide validation and clear feedback.
- Tables support pagination, sorting, and filtering.
- All major screens support responsive layouts.
- Loading, error, empty, and success states are implemented.
- Sensitive operations require appropriate authorization and confirmation.

**End of UI/UX Design Specification.**