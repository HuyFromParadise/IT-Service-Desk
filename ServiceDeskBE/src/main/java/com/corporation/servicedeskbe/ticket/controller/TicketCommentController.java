package com.corporation.servicedeskbe.ticket.controller;

import com.corporation.servicedeskbe.ticket.dto.CommentResponse;
import com.corporation.servicedeskbe.ticket.dto.CreateCommentRequest;
import com.corporation.servicedeskbe.ticket.dto.UpdateCommentRequest;
import com.corporation.servicedeskbe.ticket.service.TicketCommentService;
import com.corporation.servicedeskbe.user.entity.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class TicketCommentController {

    private final TicketCommentService commentService;

    @PostMapping("/tickets/{id}/comments")
    public ResponseEntity<CommentResponse> addComment(@PathVariable Long id,
                                                      @Valid @RequestBody CreateCommentRequest request,
                                                      @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(commentService.addComment(id, request, currentUser));
    }

    @GetMapping("/tickets/{id}/comments")
    public ResponseEntity<List<CommentResponse>> getComments(@PathVariable Long id,
                                                             @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(commentService.getCommentsByTicket(id, currentUser));
    }

    @PutMapping("/comments/{id}")
    public ResponseEntity<CommentResponse> updateComment(@PathVariable Long id,
                                                         @Valid @RequestBody UpdateCommentRequest request,
                                                         @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(commentService.updateComment(id, request, currentUser));
    }

    @DeleteMapping("/comments/{id}")
    public ResponseEntity<Void> deleteComment(@PathVariable Long id,
                                              @AuthenticationPrincipal User currentUser) {
        commentService.deleteComment(id, currentUser);
        return ResponseEntity.noContent().build();
    }
}