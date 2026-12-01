package com.corporation.servicedeskbe.role.repository;

import com.corporation.servicedeskbe.common.enums.RoleName;
import com.corporation.servicedeskbe.role.entity.Role;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface RoleRepository extends JpaRepository<Role, Long> {
    Optional<Role> findByName(RoleName name);
}
