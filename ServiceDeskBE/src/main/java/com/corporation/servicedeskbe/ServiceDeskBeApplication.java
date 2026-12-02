package com.corporation.servicedeskbe;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@EnableScheduling
@SpringBootApplication
public class ServiceDeskBeApplication {

    public static void main(String[] args) {
        SpringApplication.run(ServiceDeskBeApplication.class, args);
    }

}
