package com.corporation.servicedeskbe.user.repository;

import com.corporation.servicedeskbe.common.enums.RoleName;
import com.corporation.servicedeskbe.common.enums.UserStatus;
import com.corporation.servicedeskbe.user.entity.User;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
    boolean existsByDepartmentId(Long departmentId);
    boolean existsByDepartmentIdAndStatus(Long departmentId, UserStatus status);

    @Query("""
        SELECT DISTINCT u FROM User u
        JOIN u.roles r
        WHERE u.department.id = :departmentId
        AND r.name = :roleName
        AND (:activeOnly = false OR u.status = 'ACTIVE')
    """)
    List<User> findAgentsByDepartment(@Param("departmentId") Long departmentId, @Param("roleName")RoleName roleName, @Param("activeOnly") boolean activeOnly);
}
