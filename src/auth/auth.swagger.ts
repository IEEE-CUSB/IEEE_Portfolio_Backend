import {
  ERROR_MESSAGES,
  SUCCESS_MESSAGES,
} from '../constants/swagger-messages';

const user_example = {
  id: 'd102dadc-0b17-4e83-812b-00103b606a1f',
  name: 'Mario Raafat',
  username: 'MarioRaafat',
  email: 'mariorafat10@gmail.com',
  image_url: null,
  role: {},
  bio: 'I am famous',
  faculty: 'Engineering',
  university: 'Cairo University',
  academic_year: 3,
  major: 'Computer Science',
  phone: '+201204878505',
  verified_email: true,
  created_at: '2026-11-29T15:28:26.798Z',
};

export const get_my_access_swagger = {
  operation: {
    summary: 'Get current user access per unit',
    description:
      'Returns every org unit (branch, society, committee) where the current user holds at least one permission right now, with the permissions held there. Only active role assignments count (starts_at <= now, ends_at null or in the future), and inherit_down assignments are expanded to the units they cover. Use it to show or hide UI only: the backend re-checks the permission on every request. An empty units array means the user has no permissions anywhere.',
  },
  responses: {
    success: {
      description: 'Current user access retrieved successfully',
      schema: {
        example: {
          data: {
            units: [
              {
                unitId: '2f1c6a52-8f0e-4b8e-9a51-6f3b1f0c1a01',
                name: 'RAS',
                type: 'society',
                parentId: '0b6f2a10-1d3c-4e5f-8a9b-0c1d2e3f4a5b',
                permissions: ['event:create', 'event:read', 'event:update'],
              },
              {
                unitId: '7a9d3e44-2b1c-4d5e-8f60-7182a3b4c5d6',
                name: 'RAS IT',
                type: 'committee',
                parentId: '2f1c6a52-8f0e-4b8e-9a51-6f3b1f0c1a01',
                permissions: ['event:create', 'event:read', 'event:update'],
              },
            ],
          },
          message: SUCCESS_MESSAGES.AUTH_ME_ACCESS,
        },
      },
    },
  },
};

export const get_current_user_swagger = {
  operation: {
    summary: 'Get current user',
    description: 'Get the currently authenticated user profile information.',
  },
  responses: {
    success: {
      description: 'Current user retrieved successfully',
      schema: {
        example: {
          data: {
            ...user_example,
            role: {
              id: '550e8400-e29b-41d4-a716-446655440000',
              name: 'User',
              description: 'Regular user with basic access',
            },
          },
          count: 1,
          message: 'Current user retrieved successfully',
        },
      },
    },
  },
};

export const login_swagger = {
  operation: {
    summary: 'User login',
    description:
      'Authenticate user using email/username and password. ' +
      'An access token is returned and the refresh token is set as an httpOnly cookie. ' +
      'If the email is not verified, a verification OTP is automatically generated ' +
      'and sent to the user email. Login is denied until email verification is completed.',
  },

  responses: {
    success: {
      description: 'Login successful',
      schema: {
        example: {
          data: {
            access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
            user: {
              ...user_example,
            },
          },
          count: 1,
          message: SUCCESS_MESSAGES.LOGGED_IN,
        },
      },
      headers: {
        'Set-Cookie': {
          description: 'HttpOnly cookie containing refresh token',
          schema: {
            type: 'string',
            example:
              'refresh_token=eyJhbGciOiJIUzI1NiIs...; HttpOnly; Secure; SameSite=None',
          },
        },
      },
    },

    emailNotVerified: {
      description:
        'Email is not verified. A verification OTP is sent automatically; ' +
        '`otp_sent` is false when it could not be sent (e.g. rate limit), ' +
        'in which case the client should offer "Resend code".',
      schema: {
        example: {
          message: ERROR_MESSAGES.EMAIL_NOT_VERIFIED,
          code: 'EMAIL_NOT_VERIFIED',
          email: 'student@example.com',
          otp_sent: true,
          error: 'Email not verified',
        },
      },
    },
  },
};

export const register_swagger = {
  operation: {
    summary: 'User registration',
    description:
      'Register a new user with email, username, name, faculty, university, academic year, major, password, and an optional CV document. Email verification is required before login.',
  },
  body: {
    schema: {
      type: 'object',
      properties: {
        email: { type: 'string', example: 'student@eng.cu.edu.eg' },
        username: { type: 'string', example: 'student_eng' },
        password: { type: 'string', example: 'StrongPass123!' },
        confirmPassword: { type: 'string', example: 'StrongPass123!' },
        name: { type: 'string', example: 'Ali Said' },
        phone: { type: 'string', example: '+201001234567' },
        faculty: { type: 'string', example: 'Faculty of Engineering' },
        university: { type: 'string', example: 'Cairo University' },
        academic_year: { type: 'number', example: 3 },
        major: { type: 'string', example: 'Computer Science' },
        cv: {
          type: 'string',
          format: 'binary',
          description: 'Optional PDF or Word CV file',
        },
      },
      required: [
        'email',
        'username',
        'password',
        'confirmPassword',
        'name',
        'phone',
        'faculty',
        'university',
        'academic_year',
      ],
    },
  },
  responses: {
    success: {
      description: 'User registered successfully',
      schema: {
        example: {
          data: {
            user: { ...user_example },
          },
          count: 1,
          message: SUCCESS_MESSAGES.USER_REGISTERED,
        },
      },
    },
  },
};

export const logout_swagger = {
  operation: {
    summary: 'User logout',
    description: 'Logout user and clear refresh token cookie.',
  },
  responses: {
    success: {
      description: 'Logout successful',
      schema: {
        example: {
          data: {},
          count: 0,
          message: SUCCESS_MESSAGES.LOGGED_OUT,
        },
      },
    },
  },
};

export const generate_otp_swagger = {
  operation: {
    summary: 'Generate OTP',
    description:
      'Generate and send an OTP code to the user email for verification.',
  },
  responses: {
    success: {
      description: 'OTP generated and sent successfully',
      schema: {
        example: {
          data: {},
          count: 0,
          message: SUCCESS_MESSAGES.OTP_GENERATED,
        },
      },
    },
  },
};

export const verify_otp_swagger = {
  operation: {
    summary: 'Verify OTP',
    description: 'Verify OTP code for email verification or password reset.',
  },
  responses: {
    success: {
      description: 'OTP verified successfully',
      schema: {
        example: {
          data: {},
          count: 0,
          message: SUCCESS_MESSAGES.OTP_VERIFIED,
        },
      },
    },
  },
};

export const send_email_otp_swagger = {
  operation: {
    summary: 'Send email verification OTP',
    description:
      'Generate and send a six-digit OTP to verify the user email address. ' +
      'No authentication is required. Only unverified accounts can request an OTP.',
  },
  responses: {
    success: {
      description: 'OTP generated and sent successfully',
      schema: {
        example: {
          data: {},
          count: 0,
          message: SUCCESS_MESSAGES.OTP_GENERATED,
        },
      },
    },
  },
};

export const verify_email_otp_swagger = {
  operation: {
    summary: 'Verify email OTP',
    description:
      'Verify the six-digit OTP using the email address and OTP code. ' +
      'On successful verification, the user email is marked as verified.',
  },
  responses: {
    success: {
      description: 'Email verified successfully',
      schema: {
        example: {
          data: {},
          count: 0,
          message: SUCCESS_MESSAGES.EMAIL_VERIFIED,
        },
      },
    },
  },
};

export const send_password_reset_otp_swagger = {
  operation: {
    summary: 'Send password reset OTP',
    description:
      'Generate and send an OTP code for password reset. ' +
      'The response does not reveal whether the email address exists.',
  },
  responses: {
    success: {
      description: 'Password reset OTP sent successfully',
      schema: {
        example: {
          data: {},
          count: 0,
          message: SUCCESS_MESSAGES.PASSWORD_RESET_OTP_SENT,
        },
      },
    },
  },
};

export const reset_password_swagger = {
  operation: {
    summary: 'Reset password with OTP',
    description: 'Verify the password reset OTP and update the user password.',
  },
  responses: {
    success: {
      description: 'Password reset successfully',
      schema: {
        example: {
          data: {},
          count: 0,
          message: SUCCESS_MESSAGES.PASSWORD_RESET,
        },
      },
    },
  },
};

export const change_password_swagger = {
  operation: {
    summary: 'Change password',
    description:
      'Change the current authenticated user password using the old password.',
  },
  responses: {
    success: {
      description: 'Password changed successfully',
      schema: {
        example: {
          data: {},
          count: 0,
          message: SUCCESS_MESSAGES.PASSWORD_CHANGED,
        },
      },
    },
  },
};

export const refresh_token_swagger = {
  operation: {
    summary: 'Refresh access token',
    description:
      'Issue a new access token using the refresh token stored in the httpOnly cookie. Credentials are required.',
  },
  responses: {
    success: {
      description: 'New access token generated',
      schema: {
        example: {
          data: {
            access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
          },
          count: 1,
          message: SUCCESS_MESSAGES.NEW_ACCESS_TOKEN,
        },
      },
      headers: {
        'Set-Cookie': {
          description: 'Requires the refresh_token HttpOnly cookie',
          schema: {
            type: 'string',
          },
        },
      },
    },
  },
};

export const google_oauth_swagger = {
  operation: {
    summary: 'Initiate Google OAuth login',
    description: 'Redirects user to Google OAuth consent screen.',
  },
};

export const google_oauth_callback_swagger = {
  operation: {
    summary: 'Google OAuth callback',
    description:
      'Handles Google OAuth callback. Sets refresh token cookie and redirects without tokens in URL.',
  },
};

export const github_oauth_swagger = {
  operation: {
    summary: 'Initiate GitHub OAuth login',
    description: 'Redirects user to GitHub OAuth consent screen.',
  },
};

export const github_oauth_callback_swagger = {
  operation: {
    summary: 'GitHub OAuth callback',
    description:
      'Handles GitHub OAuth callback. Sets refresh token cookie and redirects without tokens in URL.',
  },
};
