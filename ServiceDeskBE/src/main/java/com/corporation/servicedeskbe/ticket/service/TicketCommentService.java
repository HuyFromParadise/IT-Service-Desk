package com.corporation.servicedeskbe.ticket.service;

import com.corporation.servicedeskbe.common.enums.HistoryActionType;
import com.corporation.servicedeskbe.common.enums.TicketStatus;
import com.corporation.servicedeskbe.ticket.dto.CommentResponse;
import com.corporation.servicedeskbe.ticket.dto.CreateCommentRequest;
import com.corporation.servicedeskbe.ticket.dto.UpdateCommentRequest;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import com.corporation.servicedeskbe.ticket.entity.TicketComment;
import com.corporation.servicedeskbe.ticket.entity.TicketHistory;
import com.corporation.servicedeskbe.ticket.repository.TicketCommentRepository;
import com.corporation.servicedeskbe.ticket.repository.TicketHistoryRepository;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class TicketCommentService {

    private static final Duration HARD_DELETE_WINDOW = Duration.ofMinutes(15);

    private final TicketCommentRepository commentRepository;
    private final TicketHistoryRepository historyRepository;
    private final UserRepository userRepository;
    private final TicketAccessService ticketAccessService;

    @Transactional
    public CommentResponse addComment(Long ticketId, CreateCommentRequest request, User currentUser) {
        Ticket ticket = ticketAccessService.getAuthorizedTicket(ticketId, currentUser);

        if (ticket.getStatus() == TicketStatus.CLOSED) {
            throw new IllegalStateException("Cannot add comments to a closed ticket");
        }

        // Employees can only create public comments
        boolean isStaff = currentUser.hasRole("AGENT") || currentUser.hasRole("MANAGER") || currentUser.hasRole("ADMIN");
        boolean isInternal = isStaff && request.internal();

        User author = userRepository.getReferenceById(currentUser.getId());
        TicketComment comment = TicketComment.builder()
                .ticket(ticket)
                .author(author)
                .content(request.content().trim())
                .internal(isInternal)
                .deleted(false)
                .build();

        return toResponse(commentRepository.save(comment), currentUser.getFullName());
    }

    @Transactional(readOnly = true)
    public List<CommentResponse> getCommentsByTicket(Long ticketId, User currentUser) {
        Ticket ticket = ticketAccessService.getAuthorizedTicket(ticketId, currentUser);

        boolean isStaff = currentUser.hasRole("AGENT") || currentUser.hasRole("MANAGER") || currentUser.hasRole("ADMIN");
        List<TicketComment> comments = isStaff
                ? commentRepository.findByTicketIdOrderByCreatedAtAsc(ticket.getId())
                : commentRepository.findByTicketIdAndInternalFalseOrderByCreatedAtAsc(ticket.getId());

        return comments.stream()
                .map(c -> toResponse(c, c.getAuthor().getFullName()))
                .toList();
    }

    @Transactional
    public CommentResponse updateComment(Long commentId, UpdateCommentRequest request, User currentUser) {
        TicketComment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new IllegalArgumentException("Comment not found with id: " + commentId));

        ticketAccessService.getAuthorizedTicket(comment.getTicket().getId(), currentUser);

        if (comment.getTicket().getStatus() == TicketStatus.CLOSED) {
            throw new IllegalStateException("Cannot edit comments on a closed ticket");
        }
        if (comment.isDeleted()) {
            throw new IllegalStateException("Deleted comments cannot be edited");
        }
        if (!comment.getAuthor().getId().equals(currentUser.getId())) {
            throw new AccessDeniedException("You can only edit your own comments");
        }

        comment.setContent(request.content().trim());
        return toResponse(commentRepository.save(comment), comment.getAuthor().getFullName());
    }

    @Transactional
    public void deleteComment(Long commentId, User currentUser) {
        TicketComment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new IllegalArgumentException("Comment not found with id: " + commentId));

        Ticket ticket = ticketAccessService.getAuthorizedTicket(comment.getTicket().getId(), currentUser);

        if (ticket.getStatus() == TicketStatus.CLOSED) {
            throw new IllegalStateException("Cannot delete comments on a closed ticket");
        }
        if (!comment.getAuthor().getId().equals(currentUser.getId())) {
            throw new AccessDeniedException("You can only delete your own comments");
        }
        if (comment.isDeleted()) {
            return;
        }

        boolean expiredWindow = comment.getCreatedAt().plus(HARD_DELETE_WINDOW).isBefore(Instant.now());
        boolean hasSubsequentReplies = commentRepository.existsByTicketIdAndCreatedAtAfterAndDeletedFalse(
                ticket.getId(), comment.getCreatedAt());

        if (expiredWindow || hasSubsequentReplies) {
            // Audit-trail protection: preserve timeline placeholder + record in TicketHistory
            comment.setDeleted(true);
            comment.setDeletedAt(Instant.now());
            comment.setContent("[Comment deleted by author]");
            commentRepository.save(comment);

            historyRepository.save(TicketHistory.builder()
                    .ticket(ticket)
                    .changedBy(userRepository.getReferenceById(currentUser.getId()))
                    .actionType(HistoryActionType.COMMENT_DELETED)
                    .fieldName("comment")
                    .oldValue("Comment #" + comment.getId())
                    .newValue("SOFT_DELETED")
                    .note("Comment soft-deleted to preserve audit trail")
                    .build());
        } else {
            // Within 15-minute grace window and no subsequent replies -> safe to hard delete
            commentRepository.delete(comment);
        }
    }

    private CommentResponse toResponse(TicketComment c, String authorName) {
        return new CommentResponse(
                c.getId(),
                c.getTicket().getId(),
                c.getAuthor().getId(),
                authorName,
                c.getContent(),
                c.isInternal(),
                c.isDeleted(),
                c.getCreatedAt(),
                c.getUpdatedAt()
        );
    }
}