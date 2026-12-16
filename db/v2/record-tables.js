// The records tables' fields (db/v2/records.js): each commons table a records module writes,
// with its columns' kinds, options and limits as commons gives them. A column a screen never
// writes (a device's own, a link sync keeps) isn't listed, so it can't be written by mistake.

import { F } from './record-fields.js';

const { T, L, C, D, DT, P, W, M, B, U, R } = F;

/** @type {Record<string, import('./records.js').TableSpec>} */
export const TABLES = {
  // Pets (Home)
  Pets: { name: 'Name', fields: {
    Name: T(100, { required: true }), Species: C(['Dog', 'Cat', 'Bird', 'Fish', 'Rabbit', 'Reptile', 'Horse', 'Other'], { required: true }), Breed: T(100),
    Sex: C(['Male', 'Female', 'Unknown']), IsSpayedNeutered: B, Birthdate: P, DeathDate: P, MicrochipID: T(40), Notes: L(),
  } },
  Appointments: { name: 'AppointmentType', fields: {
    PetID: R('Pets'), AppointmentType: C(['Checkup', 'Dental Cleaning', 'Eye Exam', 'Specialist', 'Urgent Care', 'Emergency', 'Telehealth', 'Therapy', 'Lab Work', 'Vaccination', 'Vet Visit', 'Grooming', 'Other'], { required: true }),
    // commons' Cancelled (its API's spelling), shown as Canceled
    Status: C(['Scheduled', 'Completed', 'Cancelled', 'Rescheduled', 'No-show'], { required: true }), ScheduledAt: { ...DT, required: true }, DurationMinutes: W(1, 1440), // (its API's spelling)
    Reason: T(200), Notes: L(),
  } },
  Vaccinations: { name: 'VaccineName', fields: {
    PetID: R('Pets'), VaccineName: T(120, { required: true }), DoseNumber: W(1, 20), DateGiven: { ...P, required: true }, NextDueDate: D, LotNumber: T(40),
  } },
};

