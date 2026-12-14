import { describe } from 'node:test';

describe('OTP concurrency test', () => {
  const API_URL = process.env.API_URL ?? 'http://localhost:3000';

  const email = process.env.TEST_EMAIL!;
  const otp = process.env.TEST_OTP!;

  it('should allow only one password reset with the same OTP', async () => {
    if (!email || !otp) {
      throw new Error('TEST_EMAIL and TEST_OTP must be provided');
    }

    const requests = [
      {
        email,
        otp,
        password: 'NewPassword123!',
        confirmPassword: 'NewPassword123!',
      },
      {
        email,
        otp,
        password: 'AnotherPassword123!',
        confirmPassword: 'AnotherPassword123!',
      },
    ];

    // Fire both requests concurrently.
    const responses = await Promise.all(
      requests.map((body) =>
        fetch(`${API_URL}/auth/password/reset`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        }),
      ),
    );

    const results = await Promise.all(
      responses.map(async (response) => ({
        status: response.status,
        body: await response.json().catch(() => null),
      })),
    );

    console.log('Request results:', results);

    const successfulRequests = results.filter(
      (result) => result.status >= 200 && result.status < 300,
    );

    expect(successfulRequests).toHaveLength(1);

    const failedRequests = results.filter((result) => result.status >= 400);

    expect(failedRequests).toHaveLength(1);
  }, 15000);
});
