package com.sabrinadecker.scheduling.service;

import com.sabrinadecker.scheduling.security.JwtService;
import com.sabrinadecker.scheduling.security.OwnerUserDetails;
import com.sabrinadecker.scheduling.web.dto.AuthResponse;
import com.sabrinadecker.scheduling.web.dto.LoginRequest;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;

    public AuthService(AuthenticationManager authenticationManager, JwtService jwtService) {
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
    }

    public AuthResponse login(LoginRequest request) {
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.email(), request.password()));
        OwnerUserDetails principal = (OwnerUserDetails) authentication.getPrincipal();
        String token =
                jwtService.generateToken(principal.getUsername(), principal.getOwner().getId());
        return new AuthResponse(token, principal.getUsername(), principal.getOwner().getName());
    }
}
