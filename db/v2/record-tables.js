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
  // Collections (Home)
  Collections: { name: 'Name', fields: {
    Name: T(120, { required: true }), CollectionType: C(['Trading Cards', 'Coins', 'Stamps', 'Comics', 'Records', 'Books', 'Toys', 'Antiques', 'Art', 'Memorabilia', 'Other']), Description: L(2000),
  } },
  CollectibleItems: { name: 'Name', fields: {
    CollectionID: R('Collections'), Name: T(200, { required: true }), Category: T(100), Year: W(1000, 2100), Edition: T(100), Identifier: T(100), Condition: C(['New', 'Like New', 'Very Good', 'Good', 'Fair', 'Poor', 'For Parts']),
    Grade: T(40), GradingCompany: T(60), Quantity: { ...W(1, 100000), required: true }, StorageLocation: T(120), Status: C(['Keeping', 'For Sale', 'Listed', 'Sold', 'Gifted', 'Lost'], { required: true }), PhotoURL: U, Notes: L(),
  } },
  // Garden (Home)
  Gardens: { name: 'Name', fields: {
    Name: T(120, { required: true }), GardenType: C(['In-Ground', 'Raised Beds', 'Container', 'Greenhouse', 'Indoor', 'Community Plot']), HardinessZone: T(10), Notes: L(),
  } },
  PlantSpecies: { name: 'CommonName', fields: {
    CommonName: T(120, { required: true }), ScientificName: T(160), PlantType: C(['Vegetable', 'Fruit', 'Herb', 'Flower', 'Tree', 'Shrub', 'Succulent', 'Houseplant', 'Grass', 'Other']),
    Sunlight: C(['Full Sun', 'Part Sun', 'Part Shade', 'Full Shade']), WaterNeeds: C(['Low', 'Medium', 'High']), HardinessZones: T(20), DaysToMaturity: W(1, 3650), IsPerennial: B, IsToxicToPets: B, Notes: L(),
  } },
  Plantings: { name: 'Nickname', fields: {
    GardenID: R('Gardens', { required: true }), PlantSpeciesID: R('PlantSpecies', { required: true }), Variety: T(120), Quantity: { ...W(1, 100000), required: true },
    StartMethod: C(['Seed', 'Seedling', 'Cutting', 'Transplant', 'Bulb']), PlantedDate: P, ExpectedHarvestDate: P, Status: C(['Planned', 'Germinating', 'Growing', 'Harvesting', 'Done', 'Died'], { required: true }), Nickname: T(80),
  } },
  PlantCareSchedules: { name: 'CareType', fields: {
    PlantingID: R('Plantings', { required: true }), CareType: C(['Water', 'Fertilize', 'Prune', 'Repot', 'Mist', 'Rotate', 'Spray'], { required: true }), IntervalDays: { ...W(1, 730), required: true }, NextDueDate: D,
  } },
  PlantCareLogs: { name: 'CareType', fields: {
    PlantingID: R('Plantings', { required: true }), CareType: C(['Water', 'Fertilize', 'Prune', 'Repot', 'Mist', 'Rotate', 'Spray', 'Observation'], { required: true }), DoneAt: { ...DT, required: true }, Notes: L(), PhotoURL: U,
  } },
};

