export enum RegistrationStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
  ATTENDED = 'attended',
}

const ALLOWED: Record<RegistrationStatus, RegistrationStatus[]> = {
  [RegistrationStatus.PENDING]: [
    RegistrationStatus.ACCEPTED,
    RegistrationStatus.REJECTED,
  ],
  [RegistrationStatus.ACCEPTED]: [RegistrationStatus.ATTENDED],
  [RegistrationStatus.REJECTED]: [],
  [RegistrationStatus.CANCELLED]: [],
  [RegistrationStatus.ATTENDED]: [],
};

export const canTransition = (
  from: RegistrationStatus,
  to: RegistrationStatus,
) => ALLOWED[from].includes(to);

export const SEAT_TAKING = [
  RegistrationStatus.ACCEPTED,
  RegistrationStatus.ATTENDED,
];
