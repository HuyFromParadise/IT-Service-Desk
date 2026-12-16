package com.corporation.servicedeskbe.ticket.controller;

import com.corporation.servicedeskbe.ticket.dto.AttachmentResponse;
import com.corporation.servicedeskbe.ticket.dto.DownloadedFile;
import com.corporation.servicedeskbe.ticket.service.TicketAttachmentService;
import com.corporation.servicedeskbe.user.entity.User;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class TicketAttachmentController {

    private final TicketAttachmentService attachmentService;

    @PostMapping(value = "/tickets/{id}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<AttachmentResponse> uploadAttachment(
            @PathVariable Long id,
            @RequestPart("file") MultipartFile file,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(attachmentService.uploadAttachment(id, file, currentUser));
    }

    @GetMapping("/tickets/{id}/attachments")
    public ResponseEntity<List<AttachmentResponse>> getTicketAttachments(
            @PathVariable Long id,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(attachmentService.getTicketAttachments(id, currentUser));
    }

    @GetMapping({"/attachments/{id}/download", "/attachments/{id}"})
    public ResponseEntity<Resource> downloadAttachment(
            @PathVariable Long id,
            @AuthenticationPrincipal User currentUser) {
        DownloadedFile downloaded = attachmentService.downloadAttachment(id, currentUser);

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(downloaded.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(downloaded.fileName(), StandardCharsets.UTF_8).build().toString())
                .body(downloaded.resource());
    }

    @DeleteMapping("/attachments/{id}")
    public ResponseEntity<Void> deleteAttachment(
            @PathVariable Long id,
            @AuthenticationPrincipal User currentUser) {
        attachmentService.deleteAttachment(id, currentUser);
        return ResponseEntity.noContent().build();
    }
}