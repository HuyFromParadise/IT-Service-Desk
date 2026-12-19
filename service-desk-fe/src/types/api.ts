/**
 * Wire types mirroring the Spring Boot DTOs in `ServiceDeskBE`.
 * Keep this file in sync with the backend records; do not invent fields.
 */
import type {
  SlaStatus,
  SlaStatusValue,
  TicketPriority,
  TicketStatus,
} from "@/constants/ticket";

export type { SlaStatus, SlaStatusValue, TicketPriority, TicketStatus };

/* ------------------------------------------------------------------ */
/* Shared                                                             */
/* ------------------------------------------------------------------ */

/** Spring Data `Page<T>` JSON shape. */
export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
  numberOfElements: number;
  empty: boolean;
}

export interface ApiErrorResponse {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
  validationErrors?: Record<string, string>;
}

export const API_ROLES = [
  "ROLE_USER",
  "ROLE_EMPLOYEE",
  "ROLE_AGENT",
  "ROLE_MANAGER",
  "ROLE_ADMIN",
] as const;

export type ApiRole = (typeof API_ROLES)[number];

export type UserStatus = "ACTIVE" | "INACTIVE" | "LOCKED";

export type SortDirection = "ASC" | "DESC";

/* ------------------------------------------------------------------ */
/* Auth & users                                                       */
/* ------------------------------------------------------------------ */

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
  departmentId?: number | null;
}

export interface UserResponse {
  id: number;
  fullName: string;
  email: string;
  status: UserStatus;
  departmentName: string | null;
  roles: ApiRole[];
}

export interface UserDetailResponse {
  id: number;
  fullName: string;
  email: string;
  status: UserStatus;
  departmentId: number | null;
  departmentName: string | null;
  roles: ApiRole[];
}

export interface CreateUserRequest {
  fullName: string;
  email: string;
  password: string;
  departmentId?: number | null;
  roles?: ApiRole[];
}

export interface UpdateUserRequest {
  fullName: string;
  email: string;
  departmentId?: number | null;
}

export interface UpdateUserRolesRequest {
  roles: ApiRole[];
}

export interface UpdateUserStatusRequest {
  status: UserStatus;
}

export interface UserQuery {
  keyword?: string;
  role?: ApiRole;
  departmentId?: number;
  status?: UserStatus;
  page?: number;
  size?: number;
  sortBy?: string;
  direction?: SortDirection;
}

/* ------------------------------------------------------------------ */
/* Departments & categories                                           */
/* ------------------------------------------------------------------ */

export interface DepartmentResponse {
  id: number;
  name: string;
  description: string | null;
  userCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentRequest {
  name: string;
  description?: string;
}

export interface CategoryResponse {
  id: number;
  name: string;
  description: string | null;
  defaultDepartmentId: number | null;
  defaultDepartmentName: string | null;
  active: boolean;
  createdAt: string;
}

export interface CategoryRequest {
  name: string;
  description?: string;
  defaultDepartmentId?: number | null;
  active?: boolean;
}

/* ------------------------------------------------------------------ */
/* Tickets                                                            */
/* ------------------------------------------------------------------ */

export interface TicketResponse {
  id: number;
  ticketNumber: string;
  title: string;
  description: string;
  categoryId: number | null;
  categoryName: string | null;
  priority: TicketPriority;
  status: TicketStatus;
  createdById: number | null;
  createdByName: string | null;
  assignedToId: number | null;
  assignedToName: string | null;
  departmentId: number | null;
  departmentName: string | null;
  resolutionNote: string | null;
  slaDueAt: string | null;
  slaStatus: SlaStatusValue | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  closedAt: string | null;
}

export interface CreateTicketRequest {
  title: string;
  description: string;
  categoryId: number;
  priority?: TicketPriority;
}

export interface UpdateTicketRequest {
  title: string;
  description: string;
  categoryId: number;
}

export interface AssignTicketRequest {
  agentId: number;
  note?: string;
}

export interface ChangePriorityRequest {
  priority: TicketPriority;
  note?: string;
}

export interface ChangeStatusRequest {
  status: TicketStatus;
  /** Required for WAITING_FOR_EMPLOYEE, RESOLVED (resolution note) and REOPENED. */
  note?: string;
}

export interface TicketQuery {
  keyword?: string;
  ticketNumber?: string;
  status?: TicketStatus;
  priority?: TicketPriority;
  categoryId?: number;
  assignedToId?: number;
  departmentId?: number;
  createdFrom?: string;
  createdTo?: string;
  slaStatus?: SlaStatus;
  page?: number;
  size?: number;
  sortBy?: string;
  direction?: SortDirection;
}

export type HistoryActionType =
  | "CREATED"
  | "STATUS_CHANGED"
  | "ASSIGNED"
  | "REASSIGNED"
  | "UNASSIGNED"
  | "PRIORITY_CHANGED"
  | "CATEGORY_CHANGED"
  | "DEPARTMENT_CHANGED"
  | "COMMENT_ADDED"
  | "ATTACHMENT_ADDED"
  | "RESOLVED"
  | "CLOSED"
  | "REOPENED"
  | "COMMENT_DELETED"
  | "ATTACHMENT_UPLOADED"
  | "ATTACHMENT_DELETED"
  | "CANCELLED";

export interface TicketHistoryResponse {
  id: number;
  ticketId: number;
  changedById: number | null;
  changedByName: string | null;
  actionType: HistoryActionType;
  fieldName: string | null;
  oldValue: string | null;
  newValue: string | null;
  note: string | null;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Comments & attachments                                             */
/* ------------------------------------------------------------------ */

export interface CommentResponse {
  id: number;
  ticketId: number;
  userId: number | null;
  authorName: string;
  content: string;
  internal: boolean;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCommentRequest {
  content: string;
  internal?: boolean;
}

export interface UpdateCommentRequest {
  content: string;
}

export interface AttachmentResponse {
  id: number;
  ticketId: number;
  uploadedById: number | null;
  uploadedByName: string | null;
  fileName: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Notifications                                                      */
/* ------------------------------------------------------------------ */

export type NotificationType =
  | "TICKET_CREATED"
  | "TICKET_ASSIGNED"
  | "STATUS_CHANGED"
  | "COMMENT_ADDED"
  | "SLA_WARNING"
  | "SLA_BREACHED";

export interface NotificationResponse {
  id: number;
  userId: number;
  ticketId: number | null;
  ticketNumber: string | null;
  title: string;
  message: string;
  type: NotificationType;
  isRead: boolean;
  createdAt: string;
}

export interface UnreadCountResponse {
  unreadCount: number;
}

/* ------------------------------------------------------------------ */
/* SLA policies                                                       */
/* ------------------------------------------------------------------ */

export interface SlaPolicyResponse {
  id: number;
  name: string;
  priority: TicketPriority;
  firstResponseMinutes: number;
  resolutionMinutes: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SlaPolicyRequest {
  name: string;
  priority: TicketPriority;
  firstResponseMinutes: number;
  resolutionMinutes: number;
  active?: boolean;
}

/* ------------------------------------------------------------------ */
/* Audit logs                                                         */
/* ------------------------------------------------------------------ */

export interface AuditLogResponse {
  id: number;
  userId: number | null;
  action: string;
  entityType: string;
  entityId: number | null;
  oldValue: string | null;
  newValue: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface AuditLogQuery {
  userId?: number;
  action?: string;
  entityType?: string;
  entityId?: number;
  from?: string;
  to?: string;
  page?: number;
  size?: number;
}

/* ------------------------------------------------------------------ */
/* Dashboards & reports                                               */
/* ------------------------------------------------------------------ */

export interface PriorityCountDto {
  priority: TicketPriority;
  count: number;
}

export interface StatusCountDto {
  status: TicketStatus;
  count: number;
}

export interface SlaComplianceDto {
  totalTrackedTickets: number;
  responseMetCount: number;
  responseBreachedCount: number;
  responseComplianceRate: number;
  resolutionMetCount: number;
  resolutionBreachedCount: number;
  resolutionComplianceRate: number;
}

export interface RecentActivityDto {
  historyId: number;
  ticketId: number;
  ticketNumber: string;
  ticketTitle: string;
  actionType: HistoryActionType;
  fieldName: string | null;
  oldValue: string | null;
  newValue: string | null;
  changedByName: string | null;
  createdAt: string;
}

export interface AgentWorkloadDto {
  agentId: number;
  agentName: string;
  agentEmail: string;
  activeTickets: number;
  inProgressTickets: number;
  overdueTickets: number;
}

export interface AgentPerformanceDto {
  agentId: number;
  agentName: string;
  agentEmail: string;
  activeTickets: number;
  resolvedTickets: number;
  overdueTickets: number;
}

export interface AdminDashboardResponse {
  totalUsers: number;
  totalDepartments: number;
  totalTickets: number;
  ticketsByPriority: PriorityCountDto[];
  slaCompliance: SlaComplianceDto;
}

export interface ManagerDashboardResponse {
  departmentId: number | null;
  departmentName: string | null;
  departmentTickets: number;
  openTickets: number;
  unassignedTickets: number;
  overdueTickets: number;
  agentWorkload: AgentWorkloadDto[];
}

export interface AgentDashboardResponse {
  assignedTickets: number;
  inProgressTickets: number;
  resolvedTickets: number;
  overdueAssignedTickets: number;
}

export interface EmployeeDashboardResponse {
  myTotalTickets: number;
  openTickets: number;
  resolvedTickets: number;
  recentActivity: RecentActivityDto[];
}
