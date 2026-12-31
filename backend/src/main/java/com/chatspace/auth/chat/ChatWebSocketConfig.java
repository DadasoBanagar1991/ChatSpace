package com.chatspace.auth.chat;

import com.chatspace.auth.security.JwtService;
import java.security.Principal;
import java.util.List;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@EnableWebSocketMessageBroker
public class ChatWebSocketConfig implements WebSocketMessageBrokerConfigurer {
  private final JwtService jwtService;

  public ChatWebSocketConfig(JwtService jwtService) { this.jwtService = jwtService; }

  @Override
  public void configureMessageBroker(MessageBrokerRegistry registry) {
    registry.enableSimpleBroker("/queue");
    registry.setApplicationDestinationPrefixes("/app");
    registry.setUserDestinationPrefix("/user");
  }

  @Override
  public void registerStompEndpoints(StompEndpointRegistry registry) {
    registry.addEndpoint("/ws").setAllowedOriginPatterns("http://localhost:5173", "http://127.0.0.1:5173");
  }

  @Override
  public void configureClientInboundChannel(ChannelRegistration registration) {
    registration.interceptors(new ChannelInterceptor() {
      @Override
      public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null) return message;
        if (StompCommand.CONNECT.equals(accessor.getCommand())) {
          String header = accessor.getFirstNativeHeader("Authorization");
          if (header == null || !header.startsWith("Bearer ")) throw new AccessDeniedException("Missing WebSocket bearer token");
          try {
            String email = jwtService.subject(header.substring(7));
            Principal principal = new UsernamePasswordAuthenticationToken(
                email, null, List.of(new SimpleGrantedAuthority("ROLE_USER")));
            accessor.setUser(principal);
          } catch (Exception ex) {
            throw new AccessDeniedException("Invalid WebSocket bearer token", ex);
          }
        } else if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
          Principal principal = accessor.getUser();
          if (principal == null || !("/user/queue/messages".equals(accessor.getDestination()) || "/user/queue/presence".equals(accessor.getDestination()) || "/user/queue/statuses".equals(accessor.getDestination()))) {
            throw new AccessDeniedException("Subscription is not allowed");
          }
        } else if (StompCommand.SEND.equals(accessor.getCommand())) {
          throw new AccessDeniedException("Client message publishing is not allowed");
        }
        return message;
      }
    });
  }
}
