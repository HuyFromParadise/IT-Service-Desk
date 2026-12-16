package com.corporation.servicedeskbe.ticket.service;

import com.corporation.servicedeskbe.common.enums.HistoryActionType;
import com.corporation.servicedeskbe.common.enums.TicketStatus;
import com.corporation.servicedeskbe.common.exception.ResourceNotFoundException;
import com.corporation.servicedeskbe.ticket.dto.AttachmentResponse;
import com.corporation.servicedeskbe.ticket.dto.DownloadedFile;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import com.corporation.servicedeskbe.ticket.entity.TicketAttachment;
import com.corporation.servicedeskbe.ticket.entity.TicketHistory;
import com.corporation.servicedeskbe.ticket.repository.TicketAttachmentRepository;
import com.corporation.servicedeskbe.ticket.repository.TicketHistoryRepository;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;

import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class TicketAttachmentService {
    private static final long MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "image/png", "image/jpeg", "image/gif", "image/webp",
            "application/pdf", "text/plain", "text/csv",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-excel",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/zip", "application/x-zip-compressed"
    );

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "png", "jpg", "jpeg", "gif", "webp",
            "pdf", "txt", "log", "csv",
            "doc", "docx", "xls", "xlsx", "zip"
    );

    private final TicketAttachmentRepository attachmentRepository;
    private final TicketHistoryRepository historyRepository;
    private final UserRepository userRepository;
    private final TicketAccessService ticketAccessService;
    @Value("${app.storage.upload-dir}")
    private String uploadDir;
    private Path rootLocation;

    @PostConstruct
    public void initStorage(){
        try {
            this.rootLocation = Paths.get(uploadDir).toAbsolutePath().normalize();
            Files.createDirectories(this.rootLocation);
        } catch (IOException e) {
            throw new IllegalStateException("Could not initialize file storage directory", e);
        }
    }

    @Transactional
    public AttachmentResponse uploadAttachment(Long ticketId, MultipartFile file, User currentUser) {
        Ticket ticket = ticketAccessService.getAuthorizedTicket(ticketId, currentUser);

        if (ticket.getStatus() == TicketStatus.CLOSED || ticket.getStatus() == TicketStatus.CANCELLED) {
            throw new IllegalStateException("Cannot upload attachments to a closed or cancelled ticket");
        }

        validateFile(file);

        String originalFilename = StringUtils.cleanPath(
                file.getOriginalFilename() != null ? file.getOriginalFilename() : "file"
        );
        String extension = getFileExtension(originalFilename);
        String storedFileName = UUID.randomUUID() + "." + extension;

        try {
            Path ticketDir = this.rootLocation.resolve(String.valueOf(ticket.getId())).normalize();
            if (!ticketDir.startsWith(this.rootLocation)) {
                throw new SecurityException("Invalid storage path");
            }
            Files.createDirectories(ticketDir);

            Path destinationFile = ticketDir.resolve(storedFileName).normalize();
            if (!destinationFile.startsWith(ticketDir)) {
                throw new SecurityException("Cannot store file outside target directory");
            }

            try (InputStream inputStream = file.getInputStream()) {
                Files.copy(inputStream, destinationFile, StandardCopyOption.REPLACE_EXISTING);
            }

            User uploader = userRepository.getReferenceById(currentUser.getId());
            TicketAttachment attachment = TicketAttachment.builder()
                    .ticket(ticket)
                    .uploadedBy(uploader)
                    .fileName(originalFilename)
                    .storedFileName(storedFileName)
                    .contentType(file.getContentType())
                    .fileSize(file.getSize())
                    .storagePath(destinationFile.toString())
                    .build();

            TicketAttachment saved = attachmentRepository.save(attachment);

            historyRepository.save(TicketHistory.builder()
                    .ticket(ticket)
                    .changedBy(uploader)
                    .actionType(HistoryActionType.ATTACHMENT_UPLOADED)
                    .fieldName("attachment")
                    .newValue(originalFilename)
                    .build());

            return toResponse(saved, currentUser.getFullName());
        } catch (IOException e) {
            throw new IllegalStateException("Failed to store uploaded file", e);
        }
    }

    @Transactional(readOnly = true)
    public List<AttachmentResponse> getTicketAttachments(Long ticketId, User currentUser) {
        Ticket ticket = ticketAccessService.getAuthorizedTicket(ticketId, currentUser);
        return attachmentRepository.findByTicketIdOrderByCreatedAtAsc(ticket.getId()).stream()
                .map(a -> toResponse(a, a.getUploadedBy().getFullName()))
                .toList();
    }

    @Transactional(readOnly = true)
    public DownloadedFile downloadAttachment(Long attachmentId, User currentUser) {
        TicketAttachment attachment = attachmentRepository.findById(attachmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Attachment not found with id: " + attachmentId));

        // Secure download authorization: only participants on the parent ticket can download
        ticketAccessService.getAuthorizedTicket(attachment.getTicket().getId(), currentUser);

        try {
            Path filePath = Paths.get(attachment.getStoragePath()).normalize();
            if (!filePath.startsWith(this.rootLocation)) {
                throw new SecurityException("Unauthorized file path access");
            }
            Resource resource = new UrlResource(filePath.toUri());
            if (!resource.exists() || !resource.isReadable()) {
                throw new IllegalStateException("File not found on storage");
            }
            return new DownloadedFile(resource, attachment.getFileName(), attachment.getContentType());
        } catch (MalformedURLException e) {
            throw new IllegalStateException("Invalid file path", e);
        }
    }

    @Transactional
    public void deleteAttachment(Long attachmentId, User currentUser) {
        TicketAttachment attachment = attachmentRepository.findById(attachmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Attachment not found with id: " + attachmentId));

        Ticket ticket = ticketAccessService.getAuthorizedTicket(attachment.getTicket().getId(), currentUser);

        if (ticket.getStatus() == TicketStatus.CLOSED || ticket.getStatus() == TicketStatus.CANCELLED) {
            throw new IllegalStateException("Cannot delete attachments from a closed or cancelled ticket");
        }

        boolean isUploader = attachment.getUploadedBy().getId().equals(currentUser.getId());
        boolean isAdminOrManager = currentUser.hasRole("ADMIN") || currentUser.hasRole("MANAGER");
        if (!isUploader && !isAdminOrManager) {
            throw new AccessDeniedException("Only the uploader or a manager/admin can delete this attachment");
        }

        try {
            Files.deleteIfExists(Paths.get(attachment.getStoragePath()));
        } catch (IOException ignored) {
        }

        attachmentRepository.delete(attachment);

        historyRepository.save(TicketHistory.builder()
                .ticket(ticket)
                .changedBy(userRepository.getReferenceById(currentUser.getId()))
                .actionType(HistoryActionType.ATTACHMENT_DELETED)
                .fieldName("attachment")
                .oldValue(attachment.getFileName())
                .build());
    }

    private void validateFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Uploaded file must not be empty");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new IllegalArgumentException("File exceeds maximum allowed size of 10 MB");
        }
        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_CONTENT_TYPES.contains(contentType.toLowerCase())) {
            throw new IllegalArgumentException("Unsupported file type: " + contentType);
        }
        String extension = getFileExtension(file.getOriginalFilename());
        if (!ALLOWED_EXTENSIONS.contains(extension.toLowerCase())) {
            throw new IllegalArgumentException("Unsupported file extension: ." + extension);
        }
    }

    private String getFileExtension(String filename) {
        if (filename == null || !filename.contains(".")) {
            throw new IllegalArgumentException("File must have a valid extension");
        }
        return filename.substring(filename.lastIndexOf('.') + 1);
    }

    private AttachmentResponse toResponse(TicketAttachment a, String uploaderName) {
        return new AttachmentResponse(
                a.getId(),
                a.getTicket().getId(),
                a.getUploadedBy().getId(),
                uploaderName,
                a.getFileName(),
                a.getContentType(),
                a.getFileSize(),
                a.getCreatedAt()
        );
    }


}
