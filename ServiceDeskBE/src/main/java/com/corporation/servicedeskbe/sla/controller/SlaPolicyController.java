package com.corporation.servicedeskbe.sla.controller;

import com.corporation.servicedeskbe.sla.dto.SlaPolicyRequest;
import com.corporation.servicedeskbe.sla.dto.SlaPolicyResponse;
import com.corporation.servicedeskbe.sla.service.SlaService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/sla/policies")
@RequiredArgsConstructor
public class SlaPolicyController {

    private final SlaService slaService;

    @GetMapping
    public ResponseEntity<List<SlaPolicyResponse>> getAllPolicies() {
        return ResponseEntity.ok(slaService.getAllPolicies());
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping
    public ResponseEntity<SlaPolicyResponse> createOrUpdatePolicy(@Valid @RequestBody SlaPolicyRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(slaService.createOrUpdatePolicy(request));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}")
    public ResponseEntity<SlaPolicyResponse> updatePolicy(@PathVariable Long id,
                                                          @Valid @RequestBody SlaPolicyRequest request) {
        return ResponseEntity.ok(slaService.updatePolicy(id, request));
    }
}
