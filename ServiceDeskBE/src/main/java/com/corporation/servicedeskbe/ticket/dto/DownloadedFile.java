package com.corporation.servicedeskbe.ticket.dto;


import org.springframework.core.io.Resource;

public record DownloadedFile(Resource resource, String fileName, String contentType) {}
