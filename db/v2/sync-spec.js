// What syncs in schema version 2, table by table: the same rules as version 1's
// sync/spec.js (fixed columns, groups, refs, parents, toggles, parts, coalesce), which the
// one merge engine (sync/merge.js) applies to either. Read that file's header first.
//
// New in version 2:
//   optionalParts  part -> [column, value]: the part's row is created only for rows with
//                  that value. An item has its own section's detail table and no other;
//                  Section is fixed, so it never needs another. Changes to the other
//                  sections' columns are ignored.
//
// Device-only columns (Feeds.Health, Posts.SourceTrashed...) and tables (ThreadPosts,
// EventDates, ItemOutLinks, OfflineCopies, logs, totals) are simply not listed.

import { SPEC_SYNC, SPEC_SYNC_ORDER, SPEC_SYNC_APP } from './spec-sync.js';
const g = (/** @type {string[]} */ ...columns) => columns;

const DETAILS = { ArticleDetails: 'Articles', EventDetails: 'Events', ThreadDetails: 'Forums', PostDetails: 'Social', EpisodeDetails: 'Podcasts', VideoDetails: 'Videos' };

// "<table>.<column>" for each column a part's source sends.
const sent = (/** @type {string} */ table, /** @type {string[]} */ ...columns) => columns.map((c) => `${table}.${c}`);

/** @type {Record<string, any>} */
export const SPEC = {
  Settings: {
    key: 'SettingKey',
    fixed: ['CreatedAt'],
    groups: { value: g('SettingValue') }, // never deleted: resetting writes JSON null
  },
  Categories: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { name: g('Name'), color: g('Color'), position: g('Position'), parent: g('ParentID'), trash: g('TrashedAt', 'TrashedWith') },
    refs: { ParentID: 'Categories' },
  },
  Tags: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      name: g('Name'), color: g('Color'), note: g('Note', 'NoteDate'), clearAfterDone: g('ClearAfterDoneDays'),
      position: g('Position'), trash: g('TrashedAt'),
    },
  },
  Feeds: {
    key: 'Key',
    fixed: ['Section', 'SourceKind', 'CreatedAt'],
    groups: {
      name: g('Name'),
      about: g('Description', 'WebsiteURL', 'ImageURL'),
      address: g('FeedURL', 'PreviousAddresses', 'FeedFormat', 'Platform', 'PlatformID'),
      filing: g('CategoryID'),
      status: g('Status'),
      fetch: g('FetchScope', 'FetchLatest', 'CheckEveryMinutes'),
      options: g('Options'),
      rules: g('Rules'),
      trash: g('TrashedAt', 'TrashedWith'),
    },
    refs: { CategoryID: 'Categories' },
  },
  Posts: {
    key: 'Key',
    fixed: [
      'FeedID', 'Section', 'Kind', 'PostURL', 'URLKey', 'PublishedAt', 'ChangedAt', 'StoryHash', 'IsSensitive', 'TrackersRemoved',
      'AddedBy', 'OriginItemID', 'CreatedAt',
      ...sent('PostBodies', 'ExternalID', 'Summary', 'Content', 'ImageURL', 'Media', 'Links', 'Language', 'CommentsURL'),
      ...sent('ArticleDetails', 'HasImages', 'CommentCount', 'IsPaywalled'),
      ...sent('EventDetails', 'StartsAt', 'EndsAt', 'IsAllDay', 'TimeZone', 'Place', 'Address', 'Latitude', 'Longitude', 'OnlineURL',
        'Cost', 'Organizer', 'Status', 'PreviousStartsAt', 'Recurrence', 'SeriesKey'),
      ...sent('ThreadDetails', 'Forum', 'Board', 'Replies', 'LastActivityAt', 'IsSolved', 'AnswerPostID'),
      ...sent('PostDetails', 'Network', 'Account', 'BoostedBy', 'Conversation', 'Boosts', 'Likes', 'Replies', 'ContentWarning',
        'HasAltText', 'Hashtags', 'MentionsYou'),
      ...sent('EpisodeDetails', 'DurationSeconds', 'Season', 'Number', 'AudioURL', 'AudioType', 'AudioBytes', 'ChaptersURL',
        'TranscriptURL', 'IsExplicit', 'People'),
      ...sent('VideoDetails', 'Platform', 'VideoID', 'DurationSeconds', 'StartsAt', 'Views', 'HasCaptions', 'Chapters', 'Playlist',
        'CanDownload'),
    ],
    groups: {
      title: g('Name', 'AuthorName'), // from the source; editable on items you added
      filing: g('CategoryID', 'FiledBy'),
      read: g('ReadAt'),
      progress: g('Progress', 'ProgressAt'),
      favorite: g('FavoritedAt'),
      done: g('DoneAt'),
      mute: g('MutedAt'),
      fullText: g('PostBodies.FullContent', 'ArticleDetails.WordCount'),
      fullTextChoice: g('ArticleDetails.FullTextChoice'),
      transcript: g('PostBodies.Transcript'),
      going: g('EventDetails.Going', 'EventDetails.GoingNote'),
      ticket: g('EventDetails.Ticket'),
      reminders: g('EventDetails.Reminders'),
      calendar: g('EventDetails.AddedToCalendarAt'),
      readPoint: g('ThreadDetails.RepliesRead', 'ThreadDetails.LastReadPostID'),
      follow: g('ThreadDetails.FollowedAt'),
      youreIn: g('ThreadDetails.YoureIn'),
      trash: g('TrashedAt', 'TrashedWith'),
    },
    // Not a parent: favorites outlive their source (0.9.2), so an item whose source is
    // deleted for good keeps itself with the link empty.
    refs: { FeedID: 'Feeds', CategoryID: 'Categories', OriginItemID: 'Posts' },
    parts: Object.fromEntries(['PostBodies', ...Object.keys(DETAILS)].map((t) => [t, 'PostID'])),
    optionalParts: Object.fromEntries(Object.entries(DETAILS).map(([t, section]) => [t, ['Section', section]])),
    coalesce: ['progress'], // changes every few seconds while playing or reading: only the newest unsent one goes
  },
  PostTags: {
    key: 'Key', // "<item key> <tag key>"
    linkKey: ['PostID', 'TagID'],
    fixed: ['CreatedAt'],
    groups: {},
    refs: { PostID: 'Posts', TagID: 'Tags' },
    parents: ['PostID', 'TagID'],
    toggle: true,
  },
  TagItemOrder: {
    key: 'Key', // "<tag key> <item key>"
    linkKey: ['TagID', 'PostID'],
    fixed: ['CreatedAt'],
    groups: { position: g('Position') },
    refs: { TagID: 'Tags', PostID: 'Posts' },
    parents: ['TagID', 'PostID'],
    toggle: true,
  },
  FeedTags: {
    key: 'Key', // "<source key> <tag key>"
    linkKey: ['FeedID', 'TagID'],
    fixed: ['CreatedAt'],
    groups: { trash: g('TrashedAt') },
    refs: { FeedID: 'Feeds', TagID: 'Tags' },
    parents: ['FeedID', 'TagID'],
    toggle: true,
  },
  UpNext: {
    key: 'Key', // "<item key>"
    linkKey: ['PostID'],
    fixed: ['CreatedAt'],
    groups: { position: g('Position') },
    refs: { PostID: 'Posts' },
    parents: ['PostID'],
    toggle: true,
  },

  People: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { name: g('Name'), note: g('Note'), linkedin: g('LinkedInSlug'), follow: g('FollowedAt'), trash: g('TrashedAt') },
  },
  PersonIdentities: {
    key: 'Key', // derived from Kind, Value and the source's key (db/v2/people.js)
    fixed: ['Kind', 'Value', 'FeedID', 'CreatedAt'],
    groups: { person: g('PersonID'), answer: g('Answer') },
    refs: { PersonID: 'People', FeedID: 'Feeds' },
    parents: ['PersonID', 'FeedID'],
  },
  Highlights: {
    key: 'Key',
    fixed: ['Kind', 'PostID', 'FeedID', 'CreatedAt'],
    groups: { text: g('Quote', 'Note'), anchor: g('Anchor', 'AtSeconds'), color: g('Color'), trash: g('TrashedAt') },
    refs: { PostID: 'Posts', FeedID: 'Feeds' },
    parents: ['PostID', 'FeedID'],
  },
  // A highlight or note you're remembering (3.5.4, added November 26): an answer changes the
  // review fields together; stopping is its own.
  HighlightCards: {
    key: 'Key', // "<moment key>"
    linkKey: ['HighlightID'],
    fixed: ['CreatedAt'],
    groups: { review: g('GapDays', 'DueAt', 'Reps', 'Lapses', 'LastAt'), paused: g('PausedAt') },
    refs: { HighlightID: 'Highlights' },
    parents: ['HighlightID'],
    toggle: true,
  },
  HighlightTags: {
    key: 'Key', // "<moment key> <tag key>"
    linkKey: ['HighlightID', 'TagID'],
    fixed: ['CreatedAt'],
    groups: {},
    refs: { HighlightID: 'Highlights', TagID: 'Tags' },
    parents: ['HighlightID', 'TagID'],
    toggle: true,
  },
  SavedViews: {
    key: 'Key',
    fixed: ['TableName', 'CreatedAt'],
    groups: { name: g('Name'), definition: g('Filters', 'Sort', 'Columns'), isDefault: g('IsDefault'), position: g('Position', 'SortOrder'), trash: g('TrashedAt') },
  },
  // Links and topics between any two records, by table and key (commons 1.16.0).
  RecordLinks: {
    key: 'Key',
    fixed: ['FromEntityType', 'FromEntityID', 'FromEntityKey', 'ToEntityType', 'ToEntityID', 'ToEntityKey', 'RelationType', 'CreatedAt'],
    groups: { note: g('Note'), trash: g('TrashedAt') },
  },
  RecordTopics: {
    key: 'Key',
    fixed: ['EntityType', 'EntityID', 'EntityKey', 'CategoryID', 'CreatedAt'],
    groups: { primary: g('IsPrimary'), trash: g('TrashedAt') },
    refs: { CategoryID: 'Categories' },
    parents: ['CategoryID'],
  },
  // Government-issued documents (commons 1.17.0). Never a full number. RenewalRuleID is sent as
  // it is: DocumentRenewalRules is a standard list whose row IDs are the same on every device.
  PersonDocuments: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      person: g('PersonID'), kind: g('Category', 'DocumentType'), name: g('Name'), issuer: g('IssuingPlaceKey'), number: g('DocumentLastFour'),
      dates: g('IssueDate', 'ExpirationDate'), renewal: g('RenewalLeadDays', 'RenewalURL', 'RenewalRuleID'), kept: g('KeptAt'), status: g('Status'), notes: g('Notes'), trash: g('TrashedAt'),
    },
    refs: { PersonID: 'People' },
    parents: ['PersonID'],
  },
  // Career and education (commons 1.18.1; Résumé and Schools). Organizations and Skills you
  // type are keyed by name, so the same one added on two devices is one row.
  Organizations: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      name: g('Name'), parent: g('ParentOrganizationID'), type: g('OrganizationType'), ids: g('WikidataID', 'WikipediaSlug', 'LinkedInSlug', 'StockTicker', 'Slug'),
      facts: g('YearFounded', 'EmployeeCount', 'EmployeeCountYear', 'EmployeeCountRange'), links: g('WebsiteURL', 'CareersURL', 'SupportURL', 'LogoImageURL'), industry: g('IndustryID'), trash: g('TrashedAt'),
    },
    refs: { ParentOrganizationID: 'Organizations', IndustryID: 'Industries' },
  },
  // NAICS industries (a commons standard list), each made the first time it's picked: industry:<code>.
  Industries: {
    key: 'Key',
    fixed: ['Code', 'CreatedAt'],
    groups: { name: g('Name', 'WikipediaSlug'), parent: g('ParentID'), trash: g('TrashedAt') },
    refs: { ParentID: 'Industries' },
  },
  PersonOrganizations: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      person: g('PersonID'), org: g('OrganizationID'), title: g('JobTitle', 'EmploymentType'), about: g('Description'), dates: g('StartDate', 'EndDate'),
      where: g('Location', 'PlaceKey', 'WorkArrangement'), supervisor: g('SupervisorPersonID'), leaving: g('ReasonForLeaving'), trash: g('TrashedAt'),
    },
    refs: { PersonID: 'People', OrganizationID: 'Organizations', SupervisorPersonID: 'People' },
    parents: ['PersonID', 'OrganizationID'],
  },
  Skills: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { name: g('Name', 'SkillType'), parent: g('ParentID'), about: g('Description'), trash: g('TrashedAt') },
    refs: { ParentID: 'Skills' },
  },
  PersonSkills: {
    key: 'Key',
    fixed: ['SkillID', 'CreatedAt'],
    groups: { person: g('PersonID'), level: g('Proficiency', 'YearsOfExperience'), trash: g('TrashedAt') },
    refs: { PersonID: 'People', SkillID: 'Skills' },
    parents: ['PersonID', 'SkillID'],
  },
  PersonEducation: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      person: g('PersonID'), org: g('OrganizationID'), credential: g('Credential'), dates: g('StartDate', 'EndDate', 'ExpectedEndDate'),
      grades: g('GPA', 'GPAScale', 'Honors'), about: g('Description'), where: g('Location', 'PlaceKey', 'WorkArrangement'), trash: g('TrashedAt'),
    },
    refs: { PersonID: 'People', OrganizationID: 'Organizations' },
    parents: ['PersonID', 'OrganizationID'],
  },
  Achievements: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      person: g('PersonID'), job: g('PersonOrganizationID'), school: g('PersonEducationID'), what: g('AchievementType', 'Name'), about: g('Description'),
      when: g('AchievedDate'), url: g('URL'), trash: g('TrashedAt'),
    },
    refs: { PersonID: 'People', PersonOrganizationID: 'PersonOrganizations', PersonEducationID: 'PersonEducation' },
    parents: ['PersonID'],
  },
  Certifications: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      issuer: g('IssuingOrganizationID'), name: g('Name', 'Abbreviation', 'Level'), about: g('Description', 'RenewalPolicy'), validity: g('ValidityMonths'),
      url: g('CertificationURL'), status: g('Status', 'RetiresOn', 'ReplacedByCertificationID'), facts: g('IsVendorNeutral', 'ExamCount', 'Cost', 'CurrencyCode'), trash: g('TrashedAt'),
    },
    refs: { IssuingOrganizationID: 'Organizations', ReplacedByCertificationID: 'Certifications' },
    parents: ['IssuingOrganizationID'],
  },
  PersonCertifications: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      person: g('PersonID'), cert: g('CertificationID'), status: g('Status'), credential: g('CredentialID', 'CredentialURL'), dates: g('IssueDate', 'ExpirationDate'), trash: g('TrashedAt'),
    },
    refs: { PersonID: 'People', CertificationID: 'Certifications' },
    parents: ['PersonID', 'CertificationID'],
  },
  // Career, deeper (December 16; commons): interviews, a question bank, references, résumé
  // versions and cover letters, and people's emails and phones. A link row's key is its two
  // rows' keys joined by ">", so the same link made on two devices is one row.
  Interviews: {
    key: 'Key', fixed: ['JobApplicationID', 'CreatedAt'],
    groups: { what: g('InterviewType'), status: g('Status'), when: g('ScheduledAt', 'DurationMinutes'), where: g('MeetingURL'), thanks: g('ThankYouSentAt'), rating: g('SelfRating'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { JobApplicationID: 'JobApplications' }, parents: ['JobApplicationID'],
  },
  InterviewParticipants: {
    key: 'Key', fixed: ['InterviewID', 'PersonID', 'CreatedAt'], groups: { trash: g('TrashedAt') },
    refs: { InterviewID: 'Interviews', PersonID: 'People' }, parents: ['InterviewID', 'PersonID'],
  },
  InterviewQuestions: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { person: g('PersonID'), what: g('QuestionType', 'AskedBy', 'Question'), answer: g('PreparedAnswer'), skill: g('SkillID'), org: g('OrganizationID'), trash: g('TrashedAt') },
    refs: { PersonID: 'People', SkillID: 'Skills', OrganizationID: 'Organizations' },
  },
  InterviewQuestionsAsked: {
    key: 'Key', fixed: ['InterviewID', 'InterviewQuestionID', 'CreatedAt'], groups: { rating: g('AnswerRating'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { InterviewID: 'Interviews', InterviewQuestionID: 'InterviewQuestions' }, parents: ['InterviewID', 'InterviewQuestionID'],
  },
  WorkReferences: {
    key: 'Key', fixed: ['ReferencePersonID', 'CreatedAt'],
    groups: { person: g('PersonID'), job: g('PersonOrganizationID'), relationship: g('Relationship'), permission: g('PermissionDate'), active: g('IsActive'), trash: g('TrashedAt') },
    refs: { PersonID: 'People', ReferencePersonID: 'People', PersonOrganizationID: 'PersonOrganizations' }, parents: ['ReferencePersonID'],
  },
  ApplicationReferences: {
    key: 'Key', fixed: ['JobApplicationID', 'WorkReferenceID', 'CreatedAt'], groups: { contacted: g('ContactedDate'), trash: g('TrashedAt') },
    refs: { JobApplicationID: 'JobApplications', WorkReferenceID: 'WorkReferences' }, parents: ['JobApplicationID', 'WorkReferenceID'],
  },
  PersonEmails: {
    key: 'Key', fixed: ['PersonID', 'CreatedAt'], groups: { email: g('Email', 'EmailType'), primary: g('IsPrimary'), trash: g('TrashedAt') },
    refs: { PersonID: 'People' }, parents: ['PersonID'],
  },
  PersonPhones: {
    key: 'Key', fixed: ['PersonID', 'CreatedAt'], groups: { phone: g('Phone', 'PhoneType'), primary: g('IsPrimary'), trash: g('TrashedAt') },
    refs: { PersonID: 'People' }, parents: ['PersonID'],
  },
  Resumes: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { person: g('PersonID'), name: g('Name'), summary: g('Summary'), contact: g('PersonEmailID', 'PersonPhoneID'), default: g('IsDefault'), file: g('FileURL'), trash: g('TrashedAt') },
    refs: { PersonID: 'People', PersonEmailID: 'PersonEmails', PersonPhoneID: 'PersonPhones' },
  },
  ResumeItems: {
    key: 'Key', fixed: ['ResumeID', 'PersonOrganizationID', 'PersonEducationID', 'PersonCertificationID', 'PersonSkillID', 'AchievementID', 'CreatedAt'],
    groups: { order: g('SortOrder'), text: g('CustomText'), trash: g('TrashedAt') },
    refs: { ResumeID: 'Resumes', PersonOrganizationID: 'PersonOrganizations', PersonEducationID: 'PersonEducation', PersonCertificationID: 'PersonCertifications', PersonSkillID: 'PersonSkills', AchievementID: 'Achievements' },
    parents: ['ResumeID'],
  },
  CoverLetters: {
    key: 'Key', fixed: ['CreatedAt'], groups: { person: g('PersonID'), name: g('Name'), content: g('Content'), file: g('FileURL'), trash: g('TrashedAt') },
    refs: { PersonID: 'People' },
  },
  Courses: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { org: g('OrganizationID'), name: g('Name', 'Level'), subject: g('SubjectID'), about: g('Description'), size: g('DurationHours'), cost: g('Cost', 'CurrencyCode'), url: g('CourseURL'), trash: g('TrashedAt') },
    refs: { OrganizationID: 'Organizations', SubjectID: 'Subjects' },
    parents: ['OrganizationID'],
  },
  PersonCourses: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      person: g('PersonID'), course: g('CourseID'), status: g('Status', 'CompletedDate'), start: g('StartDate'), cert: g('CertificateURL'),
      progress: g('ProgressPercent'), next: g('NextStep'), trash: g('TrashedAt'),
    },
    refs: { PersonID: 'People', CourseID: 'Courses' },
    parents: ['PersonID', 'CourseID'],
  },
  // Textbooks (Education, Round 2): a course's book, the book and course fixed.
  CourseBooks: {
    key: 'Key', // "<course key>><book key>"
    fixed: ['CreatedAt', 'CourseID', 'WorkID'],
    groups: { need: g('Requirement'), have: g('HaveStatus', 'ReturnBy'), isbn: g('ISBN13'), price: g('Price'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { CourseID: 'Courses', WorkID: 'Works' },
    parents: ['CourseID', 'WorkID'],
  },
  // Education, deeper (December 16; commons 1.24.0): CIP subjects made the first time they're
  // picked (subject:<code>), a school's majors and minors, and certification exams.
  Subjects: {
    key: 'Key',
    fixed: ['Code', 'CreatedAt'],
    groups: { name: g('Name'), parent: g('ParentID'), trash: g('TrashedAt') },
    refs: { ParentID: 'Subjects' },
  },
  PersonEducationSubjects: {
    key: 'Key',
    fixed: ['PersonEducationID', 'SubjectID', 'SubjectType', 'CreatedAt'],
    groups: { trash: g('TrashedAt') },
    refs: { PersonEducationID: 'PersonEducation', SubjectID: 'Subjects' },
    parents: ['PersonEducationID', 'SubjectID'],
  },
  Exams: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { org: g('OrganizationID'), cert: g('CertificationID'), name: g('Code', 'Name'), scores: g('MaxScore', 'PassingScore'), trash: g('TrashedAt') },
    refs: { OrganizationID: 'Organizations', CertificationID: 'Certifications' },
    parents: ['OrganizationID'],
  },
  PersonExams: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { person: g('PersonID'), exam: g('ExamID'), status: g('Status', 'Score'), when: g('ScheduledAt'), trash: g('TrashedAt') },
    refs: { PersonID: 'People', ExamID: 'Exams' },
    parents: ['PersonID', 'ExamID'],
  },

  // Contacts (commons Contacts + Interactions): a contact is "contact:<person key>".
  Contacts: {
    key: 'Key',
    fixed: ['PersonID', 'CreatedAt'],
    groups: { relationship: g('Relationship'), cadence: g('ReachOutEveryDays'), trash: g('TrashedAt') },
    refs: { PersonID: 'People' },
    parents: ['PersonID'],
  },
  Interactions: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      person: g('PersonID'), contact: g('ContactPersonID'), org: g('OrganizationID'), application: g('JobApplicationID'),
      what: g('InteractionType', 'InteractionDate'), notes: g('Notes'), trash: g('TrashedAt'),
    },
    refs: { PersonID: 'People', ContactPersonID: 'People', OrganizationID: 'Organizations', JobApplicationID: 'JobApplications' },
    parents: ['ContactPersonID'],
  },
  // Vehicles (commons): makes and models keyed by name; the rest go with their vehicle.
  VehicleMakes: { key: 'Key', fixed: ['CreatedAt'], groups: { org: g('OrganizationID'), name: g('Name'), trash: g('TrashedAt') }, refs: { OrganizationID: 'Organizations' } },
  VehicleModels: {
    key: 'Key', fixed: ['VehicleMakeID', 'CreatedAt'], groups: { name: g('Name'), type: g('VehicleType'), years: g('FirstYear', 'LastYear'), trash: g('TrashedAt') },
    refs: { VehicleMakeID: 'VehicleMakes' }, parents: ['VehicleMakeID'],
  },
  Vehicles: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: {
      model: g('VehicleModelID', 'ModelYear', 'Trim'), name: g('Nickname'), ids: g('VIN', 'LicensePlate'), color: g('Color'), fuel: g('FuelType'),
      bought: g('PurchaseDate', 'PurchaseMileage'), status: g('Status'), asset: g('AssetID'), trash: g('TrashedAt'),
    },
    refs: { VehicleModelID: 'VehicleModels', AssetID: 'Assets' },
  },
  OdometerReadings: {
    key: 'Key', fixed: ['VehicleID', 'CreatedAt'], groups: { reading: g('ReadingDate', 'Odometer'), trash: g('TrashedAt') },
    refs: { VehicleID: 'Vehicles' }, parents: ['VehicleID'],
  },
  ServiceRecords: {
    key: 'Key', fixed: ['VehicleID', 'CreatedAt'],
    groups: {
      what: g('ServiceDate', 'Odometer', 'ServiceType', 'Description'), cost: g('Cost', 'CurrencyCode'), next: g('NextDueMileage', 'NextDueDate'),
      receipt: g('ReceiptURL'), transaction: g('TransactionID'), trash: g('TrashedAt'),
    },
    refs: { TransactionID: 'Transactions', VehicleID: 'Vehicles' }, parents: ['VehicleID'],
  },
  ServiceReminders: {
    key: 'Key', fixed: ['VehicleID', 'ServiceType', 'CreatedAt'],
    groups: { interval: g('IntervalMiles', 'IntervalMonths'), last: g('LastDoneDate', 'LastDoneOdometer'), active: g('IsActive'), trash: g('TrashedAt') },
    refs: { VehicleID: 'Vehicles' }, parents: ['VehicleID'],
  },
  FuelLogs: {
    key: 'Key', fixed: ['VehicleID', 'CreatedAt'],
    groups: { fill: g('FilledAt', 'Odometer', 'Gallons', 'EnergyKWh', 'PricePerUnit', 'TotalCost', 'IsFullTank'), transaction: g('TransactionID'), trash: g('TrashedAt') },
    refs: { TransactionID: 'Transactions', VehicleID: 'Vehicles' }, parents: ['VehicleID'],
  },
  VehicleRegistrations: {
    key: 'Key', fixed: ['VehicleID', 'CreatedAt'],
    groups: { what: g('RegistrationType'), dates: g('IssueDate', 'ExpirationDate'), cost: g('Cost'), link: g('DocumentURL'), trash: g('TrashedAt') },
    refs: { VehicleID: 'Vehicles' }, parents: ['VehicleID'],
  },
  // Maintenance (commons): a home, its appliances, recurring jobs and the work done.
  Homes: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), about: g('HomeType', 'Ownership', 'YearBuilt', 'SquareFeet', 'Bedrooms', 'Bathrooms'), dates: g('MoveInDate', 'MoveOutDate'), place: g('PlaceKey'), asset: g('AssetID'), trash: g('TrashedAt') },
    refs: { AssetID: 'Assets' },
  },
  Appliances: {
    key: 'Key', fixed: ['HomeID', 'CreatedAt'],
    groups: { what: g('ApplianceType', 'BrandID', 'ModelNumber', 'SerialNumber', 'InstalledDate'), belonging: g('BelongingID'), manual: g('ManualURL'), filter: g('FilterSize'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { HomeID: 'Homes', BrandID: 'Brands', BelongingID: 'Belongings' }, parents: ['HomeID'],
  },
  // Pets (December 16): pets, and vaccines and visits (a pet's, a person's, or yours).
  Pets: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), about: g('Species', 'Breed', 'Sex', 'IsSpayedNeutered'), dates: g('Birthdate', 'BirthYear', 'DeathDate'), chip: g('MicrochipID'), photo: g('PhotoImageURL'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  Appointments: {
    key: 'Key', fixed: ['PersonID', 'PetID', 'CreatedAt'],
    groups: { what: g('AppointmentType', 'Reason'), status: g('Status'), when: g('ScheduledAt', 'DurationMinutes'), notes: g('Notes'), transaction: g('TransactionID'), doctor: g('DoctorID'), place: g('EstablishmentID'), insurance: g('InsurancePolicyID'), trash: g('TrashedAt') },
    refs: { TransactionID: 'Transactions', PersonID: 'People', PetID: 'Pets', DoctorID: 'Doctors', EstablishmentID: 'Establishments', InsurancePolicyID: 'InsurancePolicies' }, parents: ['PetID'],
  },
  Vaccinations: {
    key: 'Key', fixed: ['PersonID', 'PetID', 'CreatedAt'],
    groups: { what: g('VaccineName', 'DoseNumber', 'LotNumber'), given: g('DateGiven'), due: g('NextDueDate'), visit: g('AppointmentID'), trash: g('TrashedAt') },
    refs: { PersonID: 'People', PetID: 'Pets', AppointmentID: 'Appointments' }, parents: ['PetID'],
  },
  // Collections and Garden (December 16).
  Collections: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), collectionType: g('CollectionType'), description: g('Description'), trash: g('TrashedAt') },
  },
  CollectibleItems: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { collectionID: g('CollectionID'), name: g('Name'), category: g('Category'), brandID: g('BrandID'), year: g('Year'), edition: g('Edition'), identifier: g('Identifier'), condition: g('Condition'),
      grade: g('Grade', 'GradingCompany'), quantity: g('Quantity'), storageLocation: g('StorageLocation'), status: g('Status'), photoURL: g('PhotoURL'), notes: g('Notes'), asset: g('AssetID'), trash: g('TrashedAt') },
    refs: { CollectionID: 'Collections', BrandID: 'Brands', AssetID: 'Assets' },
  },
  Gardens: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), gardenType: g('GardenType'), hardinessZone: g('HardinessZone'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  PlantSpecies: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { commonName: g('CommonName'), scientificName: g('ScientificName'), plantType: g('PlantType'), sunlight: g('Sunlight'), waterNeeds: g('WaterNeeds'), hardinessZones: g('HardinessZones'),
      daysToMaturity: g('DaysToMaturity'), isPerennial: g('IsPerennial'), isToxicToPets: g('IsToxicToPets'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  Plantings: {
    key: 'Key', fixed: ['GardenID', 'PlantSpeciesID', 'CreatedAt'],
    groups: { variety: g('Variety'), quantity: g('Quantity'), startMethod: g('StartMethod'), plantedDate: g('PlantedDate'), expectedHarvestDate: g('ExpectedHarvestDate'), status: g('Status'), nickname: g('Nickname'), trash: g('TrashedAt') },
    refs: { GardenID: 'Gardens', PlantSpeciesID: 'PlantSpecies' }, parents: ['GardenID', 'PlantSpeciesID'],
  },
  PlantCareSchedules: {
    key: 'Key', fixed: ['PlantingID', 'CreatedAt'],
    groups: { careType: g('CareType'), intervalDays: g('IntervalDays'), nextDueDate: g('NextDueDate'), trash: g('TrashedAt') },
    refs: { PlantingID: 'Plantings' }, parents: ['PlantingID'],
  },
  PlantCareLogs: {
    key: 'Key', fixed: ['PlantingID', 'CreatedAt'],
    groups: { careType: g('CareType'), doneAt: g('DoneAt'), notes: g('Notes'), photoURL: g('PhotoURL'), trash: g('TrashedAt') },
    refs: { PlantingID: 'Plantings' }, parents: ['PlantingID'],
  },
  // Medical (December 16): medicines, doses, conditions and measurements; your own rows have no PersonID or PetID.
  Medications: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), genericName: g('GenericName'), medicationType: g('MedicationType'), form: g('Form'), strength: g('Strength'), organizationID: g('OrganizationID'), description: g('Description'), trash: g('TrashedAt') },
    refs: { OrganizationID: 'Organizations' },
  },
  PersonMedications: {
    key: 'Key', fixed: ['MedicationID', 'CreatedAt'],
    groups: { personID: g('PersonID'), petID: g('PetID'), dosage: g('Dosage'), frequency: g('Frequency'), instructions: g('Instructions'), startDate: g('StartDate'), endDate: g('EndDate'), refillsRemaining: g('RefillsRemaining'), status: g('Status'), lastFilledDate: g('LastFilledDate'), daysSupply: g('DaysSupply'), nextRefillDate: g('NextRefillDate'), prescribedBy: g('PrescribedByDoctorID'), pharmacy: g('PharmacyEstablishmentID'), trash: g('TrashedAt') },
    refs: { PersonID: 'People', PetID: 'Pets', MedicationID: 'Medications', PrescribedByDoctorID: 'Doctors', PharmacyEstablishmentID: 'Establishments' }, parents: ['MedicationID'],
  },
  MedicationDoses: {
    key: 'Key', fixed: ['PersonMedicationID', 'CreatedAt'],
    groups: { scheduledAt: g('ScheduledAt'), takenAt: g('TakenAt'), status: g('Status'), amount: g('Amount'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { PersonMedicationID: 'PersonMedications' }, parents: ['PersonMedicationID'],
  },
  MedicalConditions: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { personID: g('PersonID'), petID: g('PetID'), name: g('Name'), conditionType: g('ConditionType'), medicationID: g('MedicationID'), status: g('Status'), severity: g('Severity'), reaction: g('Reaction'), diagnosedDate: g('DiagnosedDate'), resolvedDate: g('ResolvedDate'), notes: g('Notes'), diagnosedBy: g('DiagnosedByDoctorID'), food: g('FoodID'), trash: g('TrashedAt') },
    refs: { FoodID: 'Foods', PersonID: 'People', PetID: 'Pets', MedicationID: 'Medications', DiagnosedByDoctorID: 'Doctors' },
  },
  // Doctors and places of care (Round 2): an establishment is "place:<slug>" or "npi:<number>"; a doctor "doctor:<person key>".
  Establishments: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { org: g('OrganizationID'), brand: g('BrandID'), name: g('Name', 'EstablishmentType'), hq: g('IsHeadquarters'), contact: g('Phone', 'WebsiteURL'), where: g('PlaceKey', 'AddressText'), wikidata: g('WikidataID'), trash: g('TrashedAt') },
    refs: { OrganizationID: 'Organizations', BrandID: 'Brands' },
  },
  Doctors: {
    key: 'Key', fixed: ['PersonID', 'CreatedAt'],
    groups: { specialty: g('Specialty'), npi: g('NPI'), place: g('EstablishmentID'), accepting: g('AcceptingNewPatients'), trash: g('TrashedAt') },
    refs: { PersonID: 'People', EstablishmentID: 'Establishments' }, parents: ['PersonID'],
  },
  MedicalFacilities: {
    key: 'Key', fixed: ['EstablishmentID', 'CreatedAt'],
    groups: { type: g('FacilityType'), walkIns: g('AcceptsWalkIns'), emergency: g('HasEmergencyServices'), trash: g('TrashedAt') },
    refs: { EstablishmentID: 'Establishments' }, parents: ['EstablishmentID'],
  },
  HealthMeasurements: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { personID: g('PersonID'), petID: g('PetID'), measurementType: g('MeasurementType'), name: g('Name'), value: g('Value'), unit: g('Unit'), reference: g('ReferenceLow', 'ReferenceHigh'), measuredAt: g('MeasuredAt'), appointmentID: g('AppointmentID'), readingGroupKey: g('ReadingGroupKey'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { PersonID: 'People', PetID: 'Pets', AppointmentID: 'Appointments' },
  },
  // Fitness (December 16): workouts and sleep; your own rows have no PersonID.
  Workouts: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { personID: g('PersonID'), name: g('Name'), workoutType: g('WorkoutType'), startedAt: g('StartedAt'), durationMinutes: g('DurationMinutes'), distanceMiles: g('DistanceMiles'), caloriesBurned: g('CaloriesBurned'), avgHeartRate: g('AvgHeartRate'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { PersonID: 'People' },
  },
  SleepLog: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { personID: g('PersonID'), sleep: g('SleepStart', 'SleepEnd'), quality: g('Quality'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { PersonID: 'People' },
  },
  // Recipes, Groceries and Meals (December 16).
  Recipes: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), description: g('Description'), mealType: g('MealType'), servings: g('Servings'), prepMinutes: g('PrepMinutes'), cookMinutes: g('CookMinutes'), instructions: g('Instructions'), sourceURL: g('SourceURL'), imageURL: g('ImageURL'), cuisine: g('CuisineID'), trash: g('TrashedAt') },
    refs: { CuisineID: 'Cuisines' },
  },
  RecipeIngredients: {
    key: 'Key', fixed: ['RecipeID', 'CreatedAt'],
    groups: { name: g('Name'), quantity: g('Quantity'), unit: g('Unit'), notes: g('Notes'), sortOrder: g('SortOrder'), food: g('FoodID'), trash: g('TrashedAt') },
    refs: { FoodID: 'Foods', RecipeID: 'Recipes' }, parents: ['RecipeID'],
  },
  MealPlans: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), startDate: g('StartDate'), endDate: g('EndDate'), trash: g('TrashedAt') },
  },
  PlannedMeals: {
    key: 'Key', fixed: ['MealPlanID', 'CreatedAt'],
    groups: { mealDate: g('MealDate'), mealType: g('MealType'), recipeID: g('RecipeID'), name: g('Name'), servings: g('Servings'), notes: g('Notes'), food: g('FoodID'), trash: g('TrashedAt') },
    refs: { FoodID: 'Foods', MealPlanID: 'MealPlans', RecipeID: 'Recipes' }, parents: ['MealPlanID'],
  },
  PantryItems: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), quantity: g('Quantity'), unit: g('Unit'), location: g('Location'), purchasedDate: g('PurchasedDate'), expirationDate: g('ExpirationDate'), lowStockThreshold: g('LowStockThreshold'), food: g('FoodID'), trash: g('TrashedAt') },
    refs: { FoodID: 'Foods' },
  },
  ShoppingLists: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), mealPlanID: g('MealPlanID'), status: g('Status'), trash: g('TrashedAt') },
    refs: { MealPlanID: 'MealPlans' },
  },
  ShoppingListItems: {
    key: 'Key', fixed: ['ShoppingListID', 'CreatedAt'],
    groups: { name: g('Name'), quantity: g('Quantity'), unit: g('Unit'), aisle: g('Aisle'), isChecked: g('IsChecked'), estimatedPrice: g('EstimatedPrice'), sortOrder: g('SortOrder'), food: g('FoodID'), trash: g('TrashedAt') },
    refs: { FoodID: 'Foods', ShoppingListID: 'ShoppingLists' }, parents: ['ShoppingListID'],
  },
  FoodLog: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { personID: g('PersonID'), recipeID: g('RecipeID'), name: g('Name'), mealType: g('MealType'), eatenAt: g('EatenAt'), servings: g('Servings'), calories: g('Calories'), notes: g('Notes'), food: g('FoodID'), nutrients: g('ProteinGrams', 'CarbGrams', 'FatGrams', 'FiberGrams', 'SugarGrams', 'SodiumMg'), trash: g('TrashedAt') },
    refs: { FoodID: 'Foods', PersonID: 'People', RecipeID: 'Recipes' },
  },
  // Budget and Taxes (December 16): accounts, transactions, the monthly plan's lines, and tax years.
  Accounts: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { organizationID: g('OrganizationID'), name: g('Name'), accountType: g('AccountType'), lastFour: g('LastFour'), currencyCode: g('CurrencyCode'), opening: g('OpeningBalance', 'OpeningDate'), creditLimit: g('CreditLimit'), interestRate: g('InterestRate'), closed: g('IsClosed', 'ClosedDate'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { OrganizationID: 'Organizations' },
  },
  Budgets: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), period: g('PeriodType', 'StartDate', 'EndDate'), currencyCode: g('CurrencyCode'), isActive: g('IsActive'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  BudgetLines: {
    key: 'Key', fixed: ['BudgetID', 'CreatedAt'],
    groups: { categoryID: g('CategoryID'), accountID: g('AccountID'), name: g('Name'), plannedAmount: g('PlannedAmount'), rollsOver: g('RollsOver'), alertPercent: g('AlertPercent'), sortOrder: g('SortOrder'), trash: g('TrashedAt') },
    refs: { BudgetID: 'Budgets', CategoryID: 'Categories', AccountID: 'Accounts' }, parents: ['BudgetID'],
  },
  Transactions: {
    key: 'Key', fixed: ['AccountID', 'CreatedAt'],
    groups: { transactionDate: g('TransactionDate'), postedDate: g('PostedDate'), amount: g('Amount'), payee: g('PayeeName', 'PayeeOrganizationID', 'PayeePersonID'), categoryID: g('CategoryID'), budgetLineID: g('BudgetLineID'), personOrganizationID: g('PersonOrganizationID'), recurringTransactionID: g('RecurringTransactionID'), transferTransactionID: g('TransferTransactionID'), units: g('Quantity', 'UnitPrice'), status: g('Status'), externalID: g('ExternalID'), isTaxDeductible: g('IsTaxDeductible'), receiptURL: g('ReceiptURL'), notes: g('Notes'), investmentID: g('InvestmentID'), trash: g('TrashedAt') },
    refs: { InvestmentID: 'Investments', AccountID: 'Accounts', PayeeOrganizationID: 'Organizations', PayeePersonID: 'People', CategoryID: 'Categories', BudgetLineID: 'BudgetLines', PersonOrganizationID: 'PersonOrganizations', RecurringTransactionID: 'RecurringTransactions', TransferTransactionID: 'Transactions' }, parents: ['AccountID'],
  },
  // Insurance, Investments and Net worth (Round 2, December 16). What a policy covers is a row
  // per person, pet or asset, made once and kept (its policy and what it covers never change).
  InsurancePolicies: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { provider: g('ProviderOrganizationID'), what: g('PolicyType', 'Name'), lastFour: g('LastFour'), status: g('Status'), cost: g('Premium', 'PremiumFrequency', 'CurrencyCode'), limits: g('Deductible', 'OutOfPocketMax', 'CoverageAmount'), dates: g('StartDate', 'RenewalDate', 'EndDate'), document: g('DocumentURL'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { ProviderOrganizationID: 'Organizations' },
  },
  InsuredPeople: {
    key: 'Key', fixed: ['PolicyID', 'PersonID', 'Role', 'CreatedAt'], groups: { trash: g('TrashedAt') },
    refs: { PolicyID: 'InsurancePolicies', PersonID: 'People' }, parents: ['PolicyID', 'PersonID'],
  },
  InsuredAssets: {
    key: 'Key', fixed: ['PolicyID', 'AssetID', 'CreatedAt'], groups: { trash: g('TrashedAt') },
    refs: { PolicyID: 'InsurancePolicies', AssetID: 'Assets' }, parents: ['PolicyID', 'AssetID'],
  },
  InsuredPets: {
    key: 'Key', fixed: ['PolicyID', 'PetID', 'CreatedAt'], groups: { trash: g('TrashedAt') },
    refs: { PolicyID: 'InsurancePolicies', PetID: 'Pets' }, parents: ['PolicyID', 'PetID'],
  },
  Assets: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), type: g('AssetType'), identifier: g('Identifier'), loan: g('LoanAccountID'), bought: g('PurchaseDate', 'PurchasePrice', 'CurrencyCode'), sold: g('IsSold', 'SoldDate', 'SalePrice'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { LoanAccountID: 'Accounts' },
  },
  AssetValuations: {
    key: 'Key', fixed: ['AssetID', 'CreatedAt'], groups: { value: g('ValuationDate', 'Value', 'Source'), trash: g('TrashedAt') },
    refs: { AssetID: 'Assets' }, parents: ['AssetID'],
  },
  Investments: {
    key: 'Key', fixed: ['AccountID', 'CreatedAt'],
    groups: { what: g('InvestmentType', 'Symbol', 'Name'), issuer: g('OrganizationID'), quantity: g('Quantity'), cost: g('CostBasis'), price: g('CurrentPrice', 'PriceAsOf'), currency: g('CurrencyCode'), trash: g('TrashedAt') },
    refs: { AccountID: 'Accounts', OrganizationID: 'Organizations' }, parents: ['AccountID'],
  },
  AccountBalances: {
    key: 'Key', fixed: ['AccountID', 'BalanceDate', 'CreatedAt'], groups: { balance: g('Balance', 'Source'), trash: g('TrashedAt') },
    refs: { AccountID: 'Accounts' }, parents: ['AccountID'],
  },
  SavingsGoals: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), account: g('AccountID'), target: g('TargetAmount', 'CurrencyCode', 'TargetDate'), start: g('StartingAmount'), status: g('Status'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { AccountID: 'Accounts' },
  },
  // Foods, cuisines and restaurant visits (Round 2, December 16).
  Foods: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name', 'FoodType'), brand: g('BrandID'), serving: g('ServingSize', 'ServingUnit', 'ServingDescription'), upc: g('UPC'), image: g('ImageURL'), about: g('Description'), trash: g('TrashedAt') },
    refs: { BrandID: 'Brands' },
  },
  Cuisines: {
    key: 'Key', fixed: ['CreatedAt'], groups: { name: g('Name'), parent: g('ParentID'), trash: g('TrashedAt') },
    refs: { ParentID: 'Cuisines' },
  },
  EstablishmentCuisines: {
    key: 'Key', fixed: ['EstablishmentID', 'CuisineID', 'CreatedAt'], groups: { trash: g('TrashedAt') },
    refs: { EstablishmentID: 'Establishments', CuisineID: 'Cuisines' }, parents: ['EstablishmentID', 'CuisineID'],
  },
  Reviews: {
    key: 'Key', fixed: ['EntityType', 'EntityID', 'EntityKey', 'CreatedAt'],
    groups: { rating: g('Rating'), words: g('Title', 'Body'), when: g('ReviewedAt'), verified: g('IsVerified'), trash: g('TrashedAt') },
  },
  TaxReturns: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { personID: g('PersonID'), spousePersonID: g('SpousePersonID'), taxYear: g('TaxYear'), jurisdiction: g('Jurisdiction'), filingStatus: g('FilingStatus'), status: g('Status'), filedDate: g('FiledDate'), refundOrAmountOwed: g('RefundOrAmountOwed'), fileURL: g('FileURL'), trash: g('TrashedAt') },
    refs: { PersonID: 'People', SpousePersonID: 'People' },
  },
  TaxDocuments: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { personID: g('PersonID'), taxReturnID: g('TaxReturnID'), taxYear: g('TaxYear'), documentType: g('DocumentType'), issuerOrganizationID: g('IssuerOrganizationID'), amount: g('Amount'), receivedDate: g('ReceivedDate'), fileURL: g('FileURL'), trash: g('TrashedAt') },
    refs: { PersonID: 'People', TaxReturnID: 'TaxReturns', IssuerOrganizationID: 'Organizations' },
  },
  // Devices and Websites (December 16). HardwareCategories is a standard list on every device,
  // so a model's HardwareCategoryID is sent as it is. A device can move to another model (its
  // maker or model was mistyped), so HardwareModelID is a group, not fixed.
  HardwareModels: {
    key: 'Key', fixed: ['ManufacturerOrganizationID', 'CreatedAt'],
    groups: { kind: g('HardwareCategoryID'), brand: g('BrandID'), name: g('Name'), number: g('ModelNumber'), dates: g('ReleaseDate'), support: g('EndOfSupportDate'), about: g('ProductURL', 'ManualURL', 'ImageURL', 'Description'), trash: g('TrashedAt') },
    refs: { ManufacturerOrganizationID: 'Organizations', BrandID: 'Brands' }, parents: ['ManufacturerOrganizationID'],
  },
  HardwareItems: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: {
      model: g('HardwareModelID'), parent: g('ParentItemID'), name: g('Name'), serial: g('SerialNumber', 'AssetTag'), status: g('Status'), person: g('AssignedPersonID'),
      bought: g('PurchaseDate', 'PurchasePrice', 'CurrencyCode', 'VendorOrganizationID'), warranty: g('WarrantyEndDate'), network: g('Hostname', 'IPAddress', 'MACAddress'), notes: g('Notes'), trash: g('TrashedAt'),
    },
    refs: { HardwareModelID: 'HardwareModels', ParentItemID: 'HardwareItems', AssignedPersonID: 'People', VendorOrganizationID: 'Organizations' }, parents: ['HardwareModelID'],
  },
  OnlineAccounts: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: {
      org: g('OrganizationID'), login: g('Username', 'LoginEmail'), mfa: g('MFAEnabled', 'MFAMethod'), manager: g('PasswordManagerEntry'), recovery: g('RecoveryEmail'),
      changed: g('LastPasswordChangeDate'), status: g('Status'), notes: g('Notes'), trash: g('TrashedAt'),
    },
    refs: { OrganizationID: 'Organizations' }, parents: ['OrganizationID'],
  },
  Domains: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), registrar: g('RegistrarOrganizationID'), dns: g('DNSProviderOrganizationID'), dates: g('RegisteredDate', 'ExpirationDate'), renew: g('IsAutoRenew'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { RegistrarOrganizationID: 'Organizations', DNSProviderOrganizationID: 'Organizations' },
  },
  Websites: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), url: g('URL'), domain: g('DomainID'), status: g('Status'), launched: g('LaunchedDate'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { DomainID: 'Domains' },
  },
  // Gifts and Notebook (December 16).
  Occasions: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { person: g('PersonID'), name: g('Name'), kind: g('OccasionType'), date: g('OccasionDate', 'MonthDay'), remind: g('RemindDaysBefore'), trash: g('TrashedAt') },
    refs: { PersonID: 'People' },
  },
  GiftIdeas: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { person: g('ForPersonID'), name: g('Name'), url: g('URL'), price: g('EstimatedPrice', 'CurrencyCode'), priority: g('Priority'), status: g('Status'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { ForPersonID: 'People' },
  },
  Gifts: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: {
      direction: g('Direction'), person: g('PersonID'), occasion: g('OccasionID'), idea: g('GiftIdeaID'), description: g('Description'), date: g('GiftDate'),
      cost: g('Cost', 'CurrencyCode'), thanks: g('ThankYouSentAt'), trash: g('TrashedAt'),
    },
    refs: { PersonID: 'People', OccasionID: 'Occasions', GiftIdeaID: 'GiftIdeas' },
  },
  // A note's subject is its table and Key, sent as they are (EntityID is this device's own).
  Notes: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { about: g('EntityType', 'EntityID', 'EntityKey'), name: g('Name'), content: g('Content', 'Format'), pinned: g('IsPinned'), archived: g('IsArchived'), trash: g('TrashedAt') },
  },
  // Trips and Flights (December 16). An airport is made the first time a flight uses it, from
  // the static airports file, and never changes after.
  Trips: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: {
      name: g('Name', 'Description'), purpose: g('Purpose'), status: g('Status'), dates: g('StartDate', 'EndDate'), cost: g('EstimatedCost', 'CurrencyCode'),
      cover: g('CoverImageURL'), notes: g('Notes'), trash: g('TrashedAt'),
    },
  },
  Reservations: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: {
      trip: g('TripID'), kind: g('ReservationType'), name: g('Name', 'Details'), who: g('ProviderOrganizationID', 'BookedViaOrganizationID'), code: g('ConfirmationCode'), status: g('Status'),
      times: g('StartAt', 'StartTimeZone', 'EndAt', 'EndTimeZone'), party: g('PartySize'), cost: g('Cost', 'CurrencyCode', 'IsPaid'), cancel: g('CancellationDeadline'),
      links: g('BookingURL', 'DocumentURL'), notes: g('Notes'), trash: g('TrashedAt'),
    },
    refs: { TripID: 'Trips', ProviderOrganizationID: 'Organizations', BookedViaOrganizationID: 'Organizations' },
  },
  ItineraryItems: {
    key: 'Key', fixed: ['TripID', 'CreatedAt'],
    groups: {
      booking: g('ReservationID'), name: g('Name', 'ItemType'), times: g('StartAt', 'EndAt', 'TimeZone'), cost: g('Cost', 'CurrencyCode'), url: g('URL'), order: g('SortOrder'), notes: g('Notes'), trash: g('TrashedAt'),
    },
    refs: { TripID: 'Trips', ReservationID: 'Reservations' }, parents: ['TripID'],
  },
  PackingItems: {
    key: 'Key', fixed: ['TripID', 'CreatedAt'],
    groups: { person: g('PersonID'), name: g('Name', 'Category', 'Quantity'), packed: g('IsPacked'), order: g('SortOrder'), trash: g('TrashedAt') },
    refs: { TripID: 'Trips', PersonID: 'People' }, parents: ['TripID'],
  },
  Airports: {
    key: 'Key', fixed: ['Code', 'ICAOCode', 'Name', 'TimeZone', 'Latitude', 'Longitude', 'CountryCode', 'Region', 'City', 'ElevationFeet', 'CreatedAt'],
    groups: { trash: g('TrashedAt') },
  },
  FlightSegments: {
    key: 'Key', fixed: ['ReservationID', 'CreatedAt'],
    groups: {
      order: g('SortOrder'), flight: g('AirlineOrganizationID', 'FlightNumber'), route: g('DepartureAirportID', 'ArrivalAirportID'), times: g('DepartureAt', 'ArrivalAt'),
      seat: g('DepartureTerminal', 'CabinClass', 'Seats'), status: g('Status'), trash: g('TrashedAt'),
    },
    refs: { ReservationID: 'Reservations', AirlineOrganizationID: 'Organizations', DepartureAirportID: 'Airports', ArrivalAirportID: 'Airports' }, parents: ['ReservationID'],
  },
  // Recalls (December 16): brands, things you own, and the recalls that match them or your vehicles.
  Brands: {
    key: 'Key', fixed: ['OrganizationID', 'CreatedAt'],
    groups: { name: g('Name'), about: g('WikidataID', 'WebsiteURL', 'LogoImageURL'), trash: g('TrashedAt') },
    refs: { OrganizationID: 'Organizations' }, parents: ['OrganizationID'],
  },
  Belongings: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: {
      what: g('Name', 'Category', 'BrandID', 'ModelNumber', 'SerialNumber'), bought: g('PurchaseDate', 'PurchasePrice', 'EstimatedValue', 'CurrencyCode', 'WarrantyEndDate'),
      files: g('PhotoURL', 'ReceiptURL'), home: g('HomeID'), notes: g('Notes'), asset: g('AssetID'), trash: g('TrashedAt'),
    },
    refs: { HomeID: 'Homes', BrandID: 'Brands', AssetID: 'Assets' },
  },
  Recalls: {
    key: 'Key', fixed: ['VehicleID', 'BelongingID', 'VehicleModelID', 'ProductID', 'Source', 'CampaignNumber', 'Component', 'Summary', 'IssuedDate', 'URL', 'Hazard', 'Remedy', 'CreatedAt'],
    groups: { status: g('Status', 'RepairedDate'), trash: g('TrashedAt') },
    refs: { VehicleID: 'Vehicles', BelongingID: 'Belongings', VehicleModelID: 'VehicleModels', ProductID: 'Products' }, parents: ['VehicleID', 'BelongingID'],
  },
  MaintenanceSchedules: {
    key: 'Key', fixed: ['HomeID', 'CreatedAt'],
    groups: { what: g('Name', 'Instructions'), appliance: g('ApplianceID'), interval: g('IntervalDays', 'DueMonth', 'DueDay'), done: g('LastDoneDate', 'NextDueDate'), active: g('IsActive'), trash: g('TrashedAt') },
    refs: { HomeID: 'Homes', ApplianceID: 'Appliances' }, parents: ['HomeID'],
  },
  MaintenanceLogs: {
    key: 'Key', fixed: ['HomeID', 'CreatedAt'],
    groups: {
      what: g('Description', 'DoneDate', 'MaintenanceScheduleID', 'ApplianceID'), who: g('ProviderOrganizationID'), cost: g('Cost', 'CurrencyCode'), notes: g('Notes'), transaction: g('TransactionID'), trash: g('TrashedAt'),
    },
    refs: { TransactionID: 'Transactions', HomeID: 'Homes', ApplianceID: 'Appliances', MaintenanceScheduleID: 'MaintenanceSchedules', ProviderOrganizationID: 'Organizations' }, parents: ['HomeID'],
  },
  // Watchlist (commons Works tables): movies and television, and how far you've got.
  Works: {
    key: 'Key', fixed: ['WorkType', 'CreatedAt'],
    groups: {
      name: g('Name', 'OriginalName'), released: g('ReleaseDate', 'ReleaseYear'), about: g('Description', 'LanguageCode'),
      ids: g('WikidataID', 'IMDbSlug', 'WikipediaSlug', 'Slug'), links: g('ImageURL', 'WebsiteURL'), trash: g('TrashedAt'),
    },
  },
  WorkParts: {
    key: 'Key', fixed: ['ParentWorkID', 'ChildWorkID', 'CreatedAt'], groups: { place: g('Position', 'DiscNumber', 'IsBonus'), trash: g('TrashedAt') },
    refs: { ParentWorkID: 'Works', ChildWorkID: 'Works' }, parents: ['ParentWorkID', 'ChildWorkID'],
  },
  PersonWorks: {
    key: 'Key', fixed: ['PersonID', 'WorkID', 'CreatedAt'],
    groups: {
      status: g('Status', 'StartedDate', 'FinishedDate', 'TimesCompleted'), progress: g('ProgressWorkID', 'ProgressValue'), rating: g('Rating'), favorite: g('IsFavorite'),
      owned: g('OwnedFormat'), platform: g('Platform'), review: g('Review'), trash: g('TrashedAt'),
    },
    refs: { PersonID: 'People', WorkID: 'Works', ProgressWorkID: 'Works' }, parents: ['WorkID'],
  },
  MovieDetails: {
    key: 'Key', fixed: ['WorkID', 'CreatedAt'], groups: { runtime: g('RuntimeMinutes'), rating: g('ContentRating'), money: g('Budget', 'BoxOffice', 'CurrencyCode'), trash: g('TrashedAt') },
    refs: { WorkID: 'Works' }, parents: ['WorkID'],
  },
  TVSeriesDetails: {
    key: 'Key', fixed: ['WorkID', 'CreatedAt'], groups: { status: g('Status'), aired: g('FirstAirDate', 'LastAirDate'), rating: g('ContentRating'), runtime: g('EpisodeRuntimeMinutes'), trash: g('TrashedAt') },
    refs: { WorkID: 'Works' }, parents: ['WorkID'],
  },
  TVEpisodeDetails: {
    key: 'Key', fixed: ['WorkID', 'CreatedAt'], groups: { aired: g('AirDate', 'AbsoluteEpisodeNumber', 'RuntimeMinutes', 'ProductionCode'), trash: g('TrashedAt') },
    refs: { WorkID: 'Works' }, parents: ['WorkID'],
  },
  WorkReleases: {
    key: 'Key', fixed: ['WorkID', 'CreatedAt'],
    groups: {
      release: g('ReleaseType', 'ReleaseDate', 'CountryCode', 'Place', 'Note', 'SortOrder'), who: g('OrganizationID'), source: g('Source', 'SourceURL'), primary: g('IsPrimary'), trash: g('TrashedAt'),
    },
    refs: { WorkID: 'Works', OrganizationID: 'Organizations' }, parents: ['WorkID'],
  },
  WorkAvailability: {
    key: 'Key', fixed: ['WorkID', 'CreatedAt'],
    groups: { where: g('OrganizationID', 'AvailabilityType', 'URL'), price: g('Price', 'CurrencyCode'), dates: g('StartDate', 'EndDate'), trash: g('TrashedAt') },
    refs: { WorkID: 'Works', OrganizationID: 'Organizations' }, parents: ['WorkID'],
  },
  // Books: who wrote one (the name as the book gives it) and the copy you have.
  WorkCredits: {
    key: 'Key', fixed: ['WorkID', 'CreatedAt'],
    groups: { who: g('PersonID', 'OrganizationID', 'CreditedAs'), role: g('CreditRole', 'BillingOrder'), trash: g('TrashedAt') },
    refs: { WorkID: 'Works', PersonID: 'People', OrganizationID: 'Organizations' }, parents: ['WorkID'],
  },
  BookEditions: {
    key: 'Key', fixed: ['WorkID', 'CreatedAt'],
    groups: {
      format: g('Format', 'Edition', 'LanguageCode'), isbn: g('ISBN13'), publisher: g('PublisherOrganizationID', 'PublicationDate'), people: g('TranslatorPersonID', 'NarratorPersonID'),
      length: g('PageCount', 'AudioDurationMinutes'), image: g('ImageURL'), trash: g('TrashedAt'),
    },
    refs: { WorkID: 'Works', PublisherOrganizationID: 'Organizations', TranslatorPersonID: 'People', NarratorPersonID: 'People' }, parents: ['WorkID'],
  },
  // Bills (commons RecurringTransactions): what you pay, and when next.
  RecurringTransactions: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      payee: g('PayeeName', 'PayeeOrganizationID', 'PayeePersonID'), job: g('PersonOrganizationID'), category: g('CategoryID'),
      amount: g('Amount', 'IsVariableAmount'), schedule: g('Frequency', 'EndDate'), due: g('NextDueDate'), autopay: g('IsAutoPay'), active: g('IsActive'),
      kind: g('RecurringType'), notes: g('Notes'), change: g('NewAmount', 'NewAmountDate'), account: g('AccountID'), trash: g('TrashedAt'),
    },
    refs: { AccountID: 'Accounts', PayeeOrganizationID: 'Organizations', PayeePersonID: 'People', PersonOrganizationID: 'PersonOrganizations', CategoryID: 'Categories' },
  },
  // Lists (redesign, commons Lists/ListItems): items go with their list.
  Lists: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { name: g('Name'), about: g('Description'), type: g('ListType'), visibility: g('Visibility'), ordered: g('IsOrdered'), trash: g('TrashedAt') },
  },
  ListItems: {
    key: 'Key',
    fixed: ['ListID', 'EntityType', 'EntityID', 'EntityKey', 'CreatedAt'],
    groups: { text: g('Text'), order: g('SortOrder'), checked: g('IsChecked'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { ListID: 'Lists' },
    parents: ['ListID'],
  },
  Interests: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { about: g('Name', 'Keywords', 'CategoryID'), following: g('IsFollowing'), order: g('SortOrder'), trash: g('TrashedAt') },
    refs: { CategoryID: 'Categories' },
  },
  MutedWords: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { phrase: g('Phrase', 'WholeWord'), scope: g('Sections'), expiry: g('ExpiresAt'), trash: g('TrashedAt') },
  },
  // My places (December 11; commons' SavedPlaces): the name, where it is (moved together),
  // its key in the places data, and the order.
  SavedPlaces: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      name: g('Name'), where: g('Label', 'Latitude', 'Longitude', 'Country', 'TimeZone'), placeKey: g('PlaceKey'), icon: g('Icon'),
      position: g('SortOrder'), isDefault: g('IsDefault'), trash: g('TrashedAt'),
    },
  },
  // Watches (December 11): what it watches, paused, and what it told you about (with when it last looked) together.
  Watches: {
    key: 'Key',
    fixed: ['WatchType', 'CreatedAt'],
    groups: {
      name: g('Name'), target: g('EntityType', 'EntityID', 'EntityKey', 'TargetURL', 'Query', 'Rule'), every: g('CheckIntervalMinutes', 'NextCheckAt'),
      checked: g('LastCheckedAt', 'LastValue', 'LastError'), active: g('IsActive'), position: g('Position'), trash: g('TrashedAt'),
    },
  },
  // What a watch found: written once, by whichever device found it first; dismissed apart.
  WatchHits: {
    key: 'Key', // "<watch key> <DedupeKey>"
    fixed: ['WatchID', 'FoundAt', 'Summary', 'URL', 'Value', 'DedupeKey', 'CreatedAt'],
    groups: { notified: g('NotifiedAt'), dismissed: g('IsDismissed'), trash: g('TrashedAt') },
    refs: { WatchID: 'Watches' },
    parents: ['WatchID'],
  },
  // Jobs (December 11): which board is fixed; a job's stage, when and its history together.
  JobBoards: {
    key: 'Key',
    fixed: ['Ats', 'Org', 'CreatedAt'],
    groups: { company: g('Company'), position: g('Position') },
  },
  JobSearches: {
    key: 'Key',
    fixed: ['Query', 'CreatedAt'],
    groups: { name: g('Name'), place: g('PlaceKey'), seen: g('Seen', 'Hits', 'CheckedAt') },
  },
  JobApplications: {
    key: 'Key',
    fixed: ['BoardJob', 'CreatedAt'],
    groups: {
      person: g('PersonID'), org: g('OrganizationID'), search: g('JobSearchID'), job: g('JobTitle', 'JobURL', 'EmploymentType', 'WorkArrangement', 'ExperienceLevel', 'Schedule'),
      about: g('JobDescription'), where: g('Location', 'PlaceKey'), pay: g('SalaryMin', 'SalaryMax', 'SalaryPeriod', 'CurrencyCode'), source: g('Source', 'SourceOrganizationID'),
      sent: g('ResumeID', 'CoverLetterID'), status: g('Status', 'StatusAt', 'AppliedDate', 'ClosedDate', 'ClosedReason'), deadline: g('ApplicationDeadline'), priority: g('Priority'),
      next: g('NextStep', 'NextAt'), notes: g('Notes'), trash: g('TrashedAt'),
    },
    refs: { PersonID: 'People', OrganizationID: 'Organizations', JobSearchID: 'JobSearches', SourceOrganizationID: 'Organizations', ResumeID: 'Resumes', CoverLetterID: 'CoverLetters' },
    parents: ['OrganizationID'],
  },
  // A tracked job's stages (December 15; commons' ApplicationStatusHistory): each written once.
  ApplicationStatusHistory: {
    key: 'Key', // "<application key> <ChangedAt>"
    fixed: ['JobApplicationID', 'Status', 'ChangedAt', 'CreatedAt'],
    groups: {},
    refs: { JobApplicationID: 'JobApplications' },
    parents: ['JobApplicationID'],
  },
  // Products (December 11): the page is fixed; what a check found travels together.
  Products: {
    key: 'Key',
    fixed: ['ProductURL', 'CreatedAt'],
    groups: {
      about: g('Name', 'Store', 'ImageURL', 'PurchaseType', 'Status', 'Notes'), price: g('Price', 'CurrencyCode', 'InStock', 'LowestPrice', 'LowestPriceAt', 'CheckedAt', 'Problem'),
      target: g('TargetPrice', 'TargetToldAt'), position: g('Position'),
    },
  },
  // A product's prices (December 15; commons' ProductPrices): each written once.
  ProductPrices: {
    key: 'Key', // "<product key> <CreatedAt>"
    fixed: ['ProductID', 'Price', 'CurrencyCode', 'InStock', 'IsOnSale', 'SourceURL', 'PriceDate', 'CreatedAt'],
    groups: {},
    refs: { ProductID: 'Products' },
    parents: ['ProductID'],
  },
  Projects: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      name: g('Name'), area: g('Area'), notes: g('Notes'), status: g('Status'), due: g('DueAt'), color: g('Color'),
      sections: g('ProjectSections'), position: g('Position'), trash: g('TrashedAt'),
    },
  },
  Tasks: {
    key: 'Key',
    fixed: ['FromItemID', 'FromHighlightID', 'FromSourceID', 'CreatedAt'],
    groups: {
      title: g('Title'),
      notes: g('Notes'),
      status: g('Status', 'WaitingOn', 'CompletedAt'),
      dates: g('DueAt', 'DueHasTime', 'StartAt', 'IsSomeday', 'SnoozedFrom'),
      priority: g('Priority'),
      favorite: g('IsFavorite', 'FavoritedAt'),
      estimate: g('EstimateMinutes'),
      project: g('ProjectID', 'ProjectSection'),
      parent: g('ParentTaskID'),
      position: g('Position'),
      repeat: g('RepeatRule'),
      reminders: g('Reminders'),
      links: g('WebLinks'),
      trash: g('TrashedAt', 'TrashedWith'),
    },
    refs: { ProjectID: 'Projects', ParentTaskID: 'Tasks', FromItemID: 'Posts', FromHighlightID: 'Highlights', FromSourceID: 'Feeds' },
    parents: ['ParentTaskID'], // a subtask goes with its task
  },
  TaskTags: {
    key: 'Key', // "<task key> <tag key>"
    linkKey: ['TaskID', 'TagID'],
    fixed: ['CreatedAt'],
    groups: {},
    refs: { TaskID: 'Tasks', TagID: 'Tags' },
    parents: ['TaskID', 'TagID'],
    toggle: true,
  },
  JournalEntries: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { title: g('Title'), body: g('Body'), date: g('EntryDate'), status: g('Status'), filing: g('CategoryID'), trash: g('TrashedAt') },
    refs: { CategoryID: 'Categories' },
  },
  JournalTags: {
    key: 'Key', // "<entry key> <tag key>"
    linkKey: ['EntryID', 'TagID'],
    fixed: ['CreatedAt'],
    groups: {},
    refs: { EntryID: 'JournalEntries', TagID: 'Tags' },
    parents: ['EntryID', 'TagID'],
    toggle: true,
  },
  // A day's check-in (14.5, added November 26): keyed by the day, so two devices' are one row.
  DayCheckIns: {
    key: 'Key', // "<YYYY-MM-DD>"
    fixed: ['Day', 'CreatedAt'],
    groups: { mood: g('Mood'), energy: g('Energy') },
  },
  JournalLinks: {
    key: 'Key', // "<entry key> <table> <target key>": the same link from two devices is one row
    fixed: ['EntryID', 'TargetTable', 'TargetKey', 'CreatedAt'],
    groups: { linked: g('LinkedAt') },
    refs: { EntryID: 'JournalEntries' },
    parents: ['EntryID'],
  },
  ProjectOptions: {
    key: 'Key', // "<project key>"
    linkKey: ['ProjectID'],
    fixed: ['CreatedAt'],
    groups: { parent: g('ParentID'), defaults: g('Defaults') },
    refs: { ProjectID: 'Projects', ParentID: 'Projects' },
    parents: ['ProjectID'],
    toggle: true,
  },
  TaskTemplates: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { name: g('Name'), about: g('Description'), active: g('IsActive'), sections: g('Sections'), trash: g('TrashedAt') },
  },
  // A template's tasks: made with it, and gone with it.
  TaskTemplateItems: {
    key: 'Key', // "<template key> <n>"
    fixed: ['TaskTemplateID', 'ParentItemID', 'CreatedAt'],
    groups: { task: g('Name', 'Description', 'Priority', 'DueOffsetDays', 'Section'), order: g('SortOrder'), trash: g('TrashedAt') },
    refs: { TaskTemplateID: 'TaskTemplates', ParentItemID: 'TaskTemplateItems' },
    parents: ['TaskTemplateID'],
  },
  // Goals (4.6, added November 26): each field its own group, as a project's.
  Goals: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { name: g('Name'), why: g('Why'), area: g('Area'), due: g('DueAt'), status: g('Status', 'CompletedAt'), position: g('Position'), trash: g('TrashedAt'),
      measure: g('MeasureType', 'TargetValue', 'StartDate', 'StartsAt') },
  },
  // A project that's a trip (4.7, added November 26): its days change together.
  ProjectTrips: {
    key: 'Key', // "<project key>"
    linkKey: ['ProjectID'],
    fixed: ['CreatedAt'],
    groups: { days: g('StartsOn', 'EndsOn'), place: g('Place') },
    refs: { ProjectID: 'Projects' },
    parents: ['ProjectID'],
    toggle: true,
  },
  ProjectGoals: {
    key: 'Key', // "<project key>"
    linkKey: ['ProjectID'],
    fixed: ['CreatedAt'],
    groups: { goal: g('GoalID') },
    refs: { ProjectID: 'Projects', GoalID: 'Goals' },
    parents: ['ProjectID'],
    toggle: true,
  },
  // A habit (5.3.6, added November 26): how many a week, and on a break.
  TaskHabits: {
    key: 'Key', // "<task key>"
    linkKey: ['TaskID'],
    fixed: ['CreatedAt'],
    groups: { target: g('PerWeek'), paused: g('PausedAt', 'ResumedAt') },
    refs: { TaskID: 'Tasks' },
    parents: ['TaskID'],
    toggle: true,
  },
  // A habit's day: keyed by the task and the day, so two devices' marks are one row.
  HabitDays: {
    key: 'Key', // "<task key> <YYYY-MM-DD>"
    fixed: ['TaskID', 'Day', 'CreatedAt'],
    groups: { kind: g('Kind') },
    refs: { TaskID: 'Tasks' },
    parents: ['TaskID'],
  },
  // A task's amount (5.3.4, added November 26): the amount and its currency change together.
  TaskAmounts: {
    key: 'Key', // "<task key>"
    linkKey: ['TaskID'],
    fixed: ['CreatedAt'],
    groups: { amount: g('Amount', 'Currency') },
    refs: { TaskID: 'Tasks' },
    parents: ['TaskID'],
    toggle: true,
  },
  TaskEvents: {
    key: 'Key',
    fixed: ['TaskID', 'Kind', 'At', 'Detail', 'CreatedAt'],
    groups: {},
    refs: { TaskID: 'Tasks' },
    parents: ['TaskID'],
  },
  // R16: a clash two devices noticed (db/v2/conflicts.js). Both may put the same row; a
  // choice (Keep, Keep it as is, changing the thing again) sets resolved, everywhere.
  Conflicts: {
    key: 'Key',
    fixed: ['TableName', 'RowKey', 'GroupName', 'KeptStamp', 'KeptValues', 'OtherStamp', 'OtherValues', 'FoundAt', 'CreatedAt'],
    groups: { resolved: g('Resolution', 'ResolvedAt') },
  },
  TaskDependencies: {
    key: 'Key', // "<task key> <blocking task key>"
    linkKey: ['TaskID', 'BlockedByTaskID'],
    fixed: ['CreatedAt'],
    groups: { trash: g('TrashedAt') },
    refs: { TaskID: 'Tasks', BlockedByTaskID: 'Tasks' },
    parents: ['TaskID', 'BlockedByTaskID'],
    toggle: true,
  },
  // A credit score you saw: the score, its model and bureau, where and when (Seymour’s own until
  // commons has one).
  CreditScores: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { score: g('Score'), model: g('Model'), bureau: g('Bureau'), source: g('Source'), scoredDate: g('ScoredDate'), trash: g('TrashedAt') },
  },
  // A credit report you pulled: the bureau, when, where from, and what was wrong (Seymour’s own
  // until commons has one).
  CreditReports: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { bureau: g('Bureau'), pulledDate: g('PulledDate'), source: g('Source'), issuesFound: g('IssuesFound'), nextFreeDate: g('NextFreeDate'), trash: g('TrashedAt') },
  },
  // A credit freeze at one bureau: frozen, thawed (until when) or not; never its PIN (Seymour’s own
  // until commons has one).
  CreditFreezes: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { bureau: g('Bureau'), status: g('Status'), changedDate: g('ChangedDate'), thawUntil: g('ThawUntil'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A dispute you sent a bureau: what, when, when its answer is due, and how it ended (Seymour’s own
  // until commons has one).
  CreditDisputes: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { item: g('Item'), bureau: g('Bureau'), sentDate: g('SentDate'), responseDueDate: g('ResponseDueDate'), outcome: g('Outcome'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // Something free you could get: money owed to you, a settlement, a help program, a giveaway,
  // sweepstakes, contest, sample, rebate or birthday freebie, with its link, worth, how often you
  // can enter, deadline and who can (Seymour’s own until commons has one).
  FreeOpportunities: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), opportunityType: g('OpportunityType'), uRL: g('URL'), estimatedValue: g('EstimatedValue'), entryFrequency: g('EntryFrequency'), endDate: g('EndDate'), eligibility: g('Eligibility'), status: g('Status'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // Something you won or got free: when, its worth, and the tax form to expect (Seymour’s own until
  // commons has one).
  FreeWins: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { prize: g('Prize'), freeOpportunityID: g('FreeOpportunityID'), wonDate: g('WonDate'), value: g('Value'), taxFormExpected: g('TaxFormExpected'), receivedDate: g('ReceivedDate'), trash: g('TrashedAt') },
    refs: { FreeOpportunityID: 'FreeOpportunities' },
  },
  // Where money comes from: a job, gig, benefits, pension, rent or interest, with its usual amount,
  // how often, and its tax form (Seymour’s own until commons has one).
  IncomeSources: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), incomeType: g('IncomeType'), expectedAmount: g('ExpectedAmount'), frequency: g('Frequency'), startDate: g('StartDate'), endDate: g('EndDate'), taxForm: g('TaxForm'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A pay stub: gross, taxes and deductions withheld, and take-home (Seymour’s own until commons has
  // one).
  PayStubs: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { incomeSourceID: g('IncomeSourceID'), payDate: g('PayDate'), periodStart: g('PeriodStart'), periodEnd: g('PeriodEnd'), gross: g('Gross'), federalIncomeTax: g('FederalIncomeTax'), stateIncomeTax: g('StateIncomeTax'), localIncomeTax: g('LocalIncomeTax'), socialSecurityTax: g('SocialSecurityTax'), medicareTax: g('MedicareTax'), retirementContribution: g('RetirementContribution'), healthInsurance: g('HealthInsurance'), otherDeductions: g('OtherDeductions'), net: g('Net'), hours: g('Hours'), trash: g('TrashedAt') },
    refs: { IncomeSourceID: 'IncomeSources' },
    parents: ['IncomeSourceID'],
  },
  // What a debt costs: its kind, balance and when, minimum payment and due day, what was borrowed
  // over what term, and the servicer (Seymour’s own until commons has one; the account itself is
  // Accounts).
  LoanDetails: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { accountID: g('AccountID'), loanType: g('LoanType'), statementBalance: g('StatementBalance'), statementDate: g('StatementDate'), minimumPayment: g('MinimumPayment'), paymentDueDay: g('PaymentDueDay'), originalAmount: g('OriginalAmount'), termMonths: g('TermMonths'), startDate: g('StartDate'), payoffDate: g('PayoffDate'), servicer: g('Servicer'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { AccountID: 'Accounts' },
    parents: ['AccountID'],
  },
  // A daily nutrition target: which nutrient, at least, at most or about, and how much (Seymour’s
  // own until commons has one).
  NutritionTargets: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { nutrient: g('Nutrient'), direction: g('Direction'), amount: g('Amount'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A dental treatment planned or done: which, the tooth, status, dates, cost and what insurance
  // pays (Seymour’s own until commons has one).
  DentalTreatments: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { procedure: g('Procedure'), tooth: g('Tooth'), status: g('Status'), plannedDate: g('PlannedDate'), doneDate: g('DoneDate'), cost: g('Cost'), insurancePays: g('InsurancePays'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A personal care routine (skin, hair, teeth, nails, shaving): when, its steps, and when you last
  // did it (Seymour’s own until commons has one).
  CareRoutines: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), schedule: g('Schedule'), steps: g('Steps'), lastDoneDate: g('LastDoneDate'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A personal care product you use: kind, brand, when opened, when to replace it, price and where
  // you buy it (Seymour’s own until commons has one).
  CareProducts: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), productType: g('ProductType'), brandName: g('BrandName'), openedDate: g('OpenedDate'), replaceDate: g('ReplaceDate'), price: g('Price'), storeName: g('StoreName'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A grooming visit: haircut, barber, nails and more, where, when, cost and tip, and how often
  // (Seymour’s own until commons has one).
  GroomingVisits: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { visitType: g('VisitType'), placeName: g('PlaceName'), visitAt: g('VisitAt'), cost: g('Cost'), tip: g('Tip'), repeatEveryWeeks: g('RepeatEveryWeeks'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // Something that helps you through a hard time, in a personal coping and safety plan: warning
  // signs, calming steps, people and lines to reach (Seymour’s own until commons has one).
  CopingTools: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), toolType: g('ToolType'), steps: g('Steps'), helpfulRating: g('HelpfulRating'), trash: g('TrashedAt') },
  },
  // A government body (legislature, department, agency, court or commission): its branch, level,
  // where, website and what it does for you. Commons’ GovernmentBodies, with a place’s name where
  // commons links Countries, States, Counties and Localities (Seymour’s own shape until it uses the
  // places tables).
  GovernmentBodies: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { organizationID: g('OrganizationID'), bodyType: g('BodyType'), branch: g('Branch'), jurisdictionLevel: g('JurisdictionLevel'), placeName: g('PlaceName'), websiteURL: g('WebsiteURL'), phone: g('Phone'), services: g('Services'), trash: g('TrashedAt') },
    refs: { OrganizationID: 'Organizations' },
    parents: ['OrganizationID'],
  },
  // A law, bill, regulation, order or ballot measure you follow: its number, where, status and
  // dates, a plain summary and the full text. Commons’ Laws, with the body’s name where commons
  // links GovernmentBodies.
  Laws: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), lawType: g('LawType'), citation: g('Citation'), body: g('Body'), status: g('Status'), introducedDate: g('IntroducedDate'), enactedDate: g('EnactedDate'), summary: g('Summary'), fullTextURL: g('FullTextURL'), trash: g('TrashedAt') },
  },
  // A right you have, in plain words: what it’s about, where it applies and its source (Seymour’s
  // own; a commons gap).
  Rights: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), topic: g('Topic'), placeName: g('PlaceName'), summary: g('Summary'), sourceURL: g('SourceURL'), trash: g('TrashedAt') },
  },
  // A court case you follow: the court, docket and citation, status, dates, outcome and opinion.
  // Commons’ CourtCases, with the court’s name where commons links GovernmentBodies.
  CourtCases: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), court: g('Court'), docketNumber: g('DocketNumber'), citation: g('Citation'), status: g('Status'), filedDate: g('FiledDate'), decidedDate: g('DecidedDate'), outcome: g('Outcome'), opinionURL: g('OpinionURL'), trash: g('TrashedAt') },
  },
  // An election where you vote: its day, level and place, and the deadlines to register, ask for a
  // mail ballot and vote early. Commons’ Elections, with a place’s name where commons links
  // Countries, States, Counties and Localities.
  Elections: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), electionType: g('ElectionType'), electionDate: g('ElectionDate'), jurisdictionLevel: g('JurisdictionLevel'), placeName: g('PlaceName'), registrationDeadline: g('RegistrationDeadline'), mailBallotRequestDeadline: g('MailBallotRequestDeadline'), earlyVotingStart: g('EarlyVotingStart'), earlyVotingEnd: g('EarlyVotingEnd'), infoURL: g('InfoURL'), resultsURL: g('ResultsURL'), trash: g('TrashedAt') },
  },
  // A candidate you follow: the election, office, party, whether they hold it now, and the outcome
  // (Seymour’s own until it uses commons’ Candidacies with People and Offices).
  Candidates: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), electionID: g('ElectionID'), office: g('Office'), party: g('Party'), isIncumbent: g('IsIncumbent'), outcome: g('Outcome'), websiteURL: g('WebsiteURL'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { ElectionID: 'Elections' },
  },
  // A museum, park, landmark or other place to visit: its kind, where, cost and free days, whether
  // you’ve been, and its website (Seymour’s own; commons’ Establishments has no museum, park or
  // attraction kinds yet).
  Attractions: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), attractionType: g('AttractionType'), placeName: g('PlaceName'), address: g('Address'), cost: g('Cost'), freeDays: g('FreeDays'), status: g('Status'), visitedDate: g('VisitedDate'), websiteURL: g('WebsiteURL'), phone: g('Phone'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A library card: the library, the card’s last four only, where, when it expires, what the library
  // lends free, and its site and catalog (Seymour’s own; commons’ Memberships is shaped for paid
  // plans).
  LibraryCards: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), cardLastFour: g('CardLastFour'), placeName: g('PlaceName'), expiresDate: g('ExpiresDate'), lends: g('Lends'), websiteURL: g('WebsiteURL'), catalogURL: g('CatalogURL'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // Something borrowed from a library, or on hold: title, library, format, status, borrowed and due
  // dates and renewals (Seymour’s own until commons has one).
  LibraryLoans: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { title: g('Title'), libraryCardID: g('LibraryCardID'), format: g('Format'), status: g('Status'), borrowedDate: g('BorrowedDate'), dueDate: g('DueDate'), returnedDate: g('ReturnedDate'), renewals: g('Renewals'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { LibraryCardID: 'LibraryCards' },
  },
  // A public dataset you use or follow: who publishes it, topic, format, how often it’s updated, its
  // license, page, and when you last looked (Seymour’s own until commons has one).
  Datasets: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), publisherName: g('PublisherName'), topic: g('Topic'), format: g('Format'), updateFrequency: g('UpdateFrequency'), license: g('License'), dataURL: g('DataURL'), lastCheckedDate: g('LastCheckedDate'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A place for shows: a cinema, comedy club, theater, concert hall or arena, where it is, its site
  // and what’s-on page (Seymour’s own; commons’ Establishments has no cinema or comedy club kinds).
  Venues: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), venueType: g('VenueType'), placeName: g('PlaceName'), address: g('Address'), phone: g('Phone'), websiteURL: g('WebsiteURL'), calendarURL: g('CalendarURL'), isFavorite: g('IsFavorite'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A person or company behind what you watch and hear that you follow: an actor, director,
  // comedian, host, playwright, studio, network or theater company (Seymour’s own; commons credits
  // them on Works through WorkCredits).
  Creators: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), role: g('Role'), knownFor: g('KnownFor'), websiteURL: g('WebsiteURL'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A radio station you listen to, on air or online: call letters, band and frequency, where, what
  // it plays, and its stream and site (Seymour’s own; a commons gap).
  RadioStations: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), callSign: g('CallSign'), band: g('Band'), frequency: g('Frequency'), placeName: g('PlaceName'), genre: g('Genre'), streamURL: g('StreamURL'), websiteURL: g('WebsiteURL'), isFavorite: g('IsFavorite'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A live show you want to see or have tickets for: a comedy show, play, musical, opera or dance,
  // who’s in it, the venue, when, the run’s end, status, price and seats (Seymour’s own; commons’
  // Events with an EventType).
  Shows: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), showType: g('ShowType'), performer: g('Performer'), venueID: g('VenueID'), startsAt: g('StartsAt'), endsOn: g('EndsOn'), status: g('Status'), ticketPrice: g('TicketPrice'), seats: g('Seats'), ticketURL: g('TicketURL'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { VenueID: 'Venues' },
  },
  // A stand-up special to watch or that you’ve watched: the comic, year, where to watch, your stars
  // (Seymour’s own until it uses commons’ Works of the kind Stand-up Special).
  Specials: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), comedianName: g('ComedianName'), releaseYear: g('ReleaseYear'), whereToWatch: g('WhereToWatch'), watchURL: g('WatchURL'), status: g('Status'), rating: g('Rating'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A local rule to remember: what it’s about, whose rule (HOA, city, county, state, landlord),
  // where, what it says, the penalty and its source (Seymour’s own; a commons gap).
  LocalRules: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), topic: g('Topic'), level: g('Level'), placeName: g('PlaceName'), summary: g('Summary'), penalty: g('Penalty'), sourceURL: g('SourceURL'), checkedDate: g('CheckedDate'), trash: g('TrashedAt') },
  },
  // A permit or license you need or have: what for, kind, who issues it, its number, status, dates
  // and fee (Seymour’s own; a commons gap).
  Permits: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), permitType: g('PermitType'), issuer: g('Issuer'), permitNumber: g('PermitNumber'), status: g('Status'), appliedDate: g('AppliedDate'), issuedDate: g('IssuedDate'), expiresDate: g('ExpiresDate'), fee: g('Fee'), infoURL: g('InfoURL'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A local business or person you rely on: plumber, mechanic, sitter and more, who to ask for,
  // phone, when you last used them, your stars and whether you checked their license (Seymour’s own;
  // commons’ Establishments with Reviews).
  LocalServices: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), serviceType: g('ServiceType'), contactName: g('ContactName'), phone: g('Phone'), websiteURL: g('WebsiteURL'), placeName: g('PlaceName'), lastUsedDate: g('LastUsedDate'), rating: g('Rating'), licenseChecked: g('LicenseChecked'), licenseNumber: g('LicenseNumber'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A community group near you: neighborhood association, food bank, mutual aid, club, volunteer or
  // support group, when it meets, how to reach it and whether you’re part of it (Seymour’s own;
  // commons’ Organizations).
  CommunityGroups: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), groupType: g('GroupType'), placeName: g('PlaceName'), meetingSchedule: g('MeetingSchedule'), phone: g('Phone'), websiteURL: g('WebsiteURL'), isMember: g('IsMember'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A historic place near you or that you’ve been to: its kind, where, when it’s from, its National
  // Register number, whether you’ve visited, a page about it and its story (Seymour’s own; a commons
  // gap).
  HistoricPlaces: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), siteType: g('SiteType'), placeName: g('PlaceName'), period: g('Period'), nRHPReferenceNumber: g('NRHPReferenceNumber'), status: g('Status'), visitedDate: g('VisitedDate'), websiteURL: g('WebsiteURL'), story: g('Story'), trash: g('TrashedAt') },
  },
  // A piece of local history you found or were told: where, when, the story and its source
  // (Seymour’s own until commons has one).
  HistoryNotes: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { title: g('Title'), placeName: g('PlaceName'), period: g('Period'), story: g('Story'), sourceName: g('SourceName'), sourceURL: g('SourceURL'), trash: g('TrashedAt') },
  },
  // A local event you might go to: a festival, market, parade, meeting or class, where and when,
  // cost, and whether you’re going (Seymour’s own; commons’ Events with a place).
  LocalEvents: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), eventType: g('EventType'), placeName: g('PlaceName'), startsAt: g('StartsAt'), endsOn: g('EndsOn'), cost: g('Cost'), price: g('Price'), status: g('Status'), infoURL: g('InfoURL'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // A species you follow, have seen or want to: common and scientific names, kingdom and group,
  // whether it’s native or invasive where you are, its conservation status, any danger, your list,
  // and its iNaturalist number and page (Seymour’s own; a commons gap).
  Species: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { commonName: g('CommonName'), scientificName: g('ScientificName'), kingdom: g('Kingdom'), taxonGroup: g('TaxonGroup'), nativeStatus: g('NativeStatus'), conservationStatus: g('ConservationStatus'), hazard: g('Hazard'), listStatus: g('ListStatus'), iNaturalistTaxonID: g('INaturalistTaxonID'), infoURL: g('InfoURL'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // Something living you saw: which species, when, where, how many, your notes and a link to your
  // iNaturalist or eBird record (Seymour’s own; a commons gap).
  Sightings: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { speciesID: g('SpeciesID'), seenAt: g('SeenAt'), placeName: g('PlaceName'), count: g('Count'), observationURL: g('ObservationURL'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { SpeciesID: 'Species' },
    parents: ['SpeciesID'],
  },
  // A site or page you keep, with or without a feed: its name, address, what it’s for, whether it’s
  // a favorite or read, and your notes (commons Bookmarks, without the user, organization, author,
  // post and image links Seymour doesn’t use yet).
  Bookmarks: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), uRL: g('URL'), description: g('Description'), isFavorite: g('IsFavorite'), isRead: g('IsRead'), notes: g('Notes'), trash: g('TrashedAt') },
  },
  // An operating system, app or other software you use or are looking at: its name, kind, who makes
  // it, what it costs, its license, website and source code, and what you use it for (commons
  // SoftwareProducts, without its image).
  SoftwareProducts: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { name: g('Name'), softwareType: g('SoftwareType'), developerOrganizationID: g('DeveloperOrganizationID'), licenseModel: g('LicenseModel'), openSourceLicense: g('OpenSourceLicense'), websiteURL: g('WebsiteURL'), repositoryURL: g('RepositoryURL'), description: g('Description'), trash: g('TrashedAt') },
    refs: { DeveloperOrganizationID: 'Organizations' },
  },
  // A license or subscription for an app: which app, its kind, the last four characters of its key
  // (never the whole key), seats, when it was bought and renews or ends, what it costs and how
  // often, and notes (commons SoftwareLicenses, without the user and vendor).
  SoftwareLicenses: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { softwareProductID: g('SoftwareProductID'), licenseType: g('LicenseType'), licenseKeyLastFour: g('LicenseKeyLastFour'), seats: g('Seats'), purchaseDate: g('PurchaseDate'), expirationDate: g('ExpirationDate'), cost: g('Cost'), billingFrequency: g('BillingFrequency'), notes: g('Notes'), trash: g('TrashedAt') },
    refs: { SoftwareProductID: 'SoftwareProducts' },
    parents: ['SoftwareProductID'],
  },
  // A version of an operating system: which system, its version, channel, when it came out and when
  // its security updates end (from endoflife.date when looked up), whether it is long-term support,
  // and its release notes (commons SoftwareVersions).
  SoftwareVersions: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { softwareProductID: g('SoftwareProductID'), versionNumber: g('VersionNumber'), releaseChannel: g('ReleaseChannel'), releaseDate: g('ReleaseDate'), endOfSupportDate: g('EndOfSupportDate'), isLTS: g('IsLTS'), releaseNotesURL: g('ReleaseNotesURL'), trash: g('TrashedAt') },
    refs: { SoftwareProductID: 'SoftwareProducts' },
    parents: ['SoftwareProductID'],
  },
  // Which device runs which system version: the device, the version, when it was put on, and whether
  // it updates itself (commons SoftwareInstallations, without its license).
  SoftwareInstallations: {
    key: 'Key', fixed: ['CreatedAt'],
    groups: { hardwareItemID: g('HardwareItemID'), softwareVersionID: g('SoftwareVersionID'), installedDate: g('InstalledDate'), isAutoUpdate: g('IsAutoUpdate'), trash: g('TrashedAt') },
    refs: { HardwareItemID: 'HardwareItems', SoftwareVersionID: 'SoftwareVersions' },
    parents: ['HardwareItemID', 'SoftwareVersionID'],
  },
};

// The in-depth design's new tables (db/v2/spec-sync.js, written by scripts/spec-app.mjs). A hand-written entry wins.
for (const [name, spec] of Object.entries(SPEC_SYNC)) SPEC[name] ??= spec;
// Columns the design's tabs added to the app's own tables: each its own group.
for (const [name, extra] of Object.entries(SPEC_SYNC_APP)) {
  const mine = /** @type {any} */ (SPEC)[name];
  if (!mine) continue;
  for (const [group, cols] of Object.entries(extra.groups)) mine.groups[group] ??= cols;
  if (extra.refs) mine.refs = { ...(mine.refs ?? {}), ...extra.refs };
}

// The order rows are created in when a snapshot or a fresh device has many at once, so
// parents come before the rows that need them.
export const ORDER = ['Settings', 'Categories', 'Tags', 'Feeds', 'People', 'PersonIdentities', 'Posts', 'PostTags', 'TagItemOrder', 'FeedTags',
  'UpNext', 'Highlights', 'HighlightCards', 'HighlightTags', 'SavedViews', 'MutedWords', 'SavedPlaces', 'Watches', 'WatchHits', 'JobBoards', 'JobSearches', 'Products', 'ProductPrices', 'Goals', 'Projects', 'ProjectOptions', 'ProjectGoals', 'ProjectTrips', 'TaskTemplates', 'TaskTemplateItems', 'Tasks', 'TaskTags', 'TaskDependencies', 'TaskAmounts', 'TaskHabits', 'HabitDays', 'TaskEvents',
  'JournalEntries', 'JournalTags', 'JournalLinks', 'DayCheckIns', 'RecordLinks', 'RecordTopics', 'Interests', 'PersonDocuments', 'Lists', 'ListItems',
  'Industries', 'Organizations', 'Skills', 'Certifications', 'PersonOrganizations', 'PersonEducation', 'PersonSkills', 'PersonCertifications', 'Achievements', 'PersonEmails', 'PersonPhones', 'Resumes', 'ResumeItems', 'CoverLetters', 'JobApplications', 'ApplicationStatusHistory', 'Interviews', 'InterviewParticipants', 'InterviewQuestions', 'InterviewQuestionsAsked', 'WorkReferences', 'ApplicationReferences', 'Subjects', 'Courses', 'PersonCourses', 'PersonEducationSubjects', 'Exams', 'PersonExams', 'Contacts', 'Interactions', 'Accounts', 'Assets', 'AssetValuations', 'Investments', 'AccountBalances', 'SavingsGoals', 'InsurancePolicies', 'InsuredPeople', 'InsuredAssets', 'RecurringTransactions', 'Budgets', 'BudgetLines', 'Transactions', 'VehicleMakes', 'VehicleModels', 'Vehicles', 'OdometerReadings', 'ServiceRecords', 'ServiceReminders', 'FuelLogs', 'VehicleRegistrations', 'Brands', 'Foods', 'Cuisines', 'Homes', 'Belongings', 'Appliances', 'MaintenanceSchedules', 'MaintenanceLogs', 'Works', 'WorkParts', 'PersonWorks', 'MovieDetails', 'TVSeriesDetails', 'TVEpisodeDetails', 'WorkReleases', 'WorkAvailability', 'WorkCredits', 'BookEditions', 'CourseBooks', 'Recalls', 'Pets', 'InsuredPets', 'Establishments', 'EstablishmentCuisines', 'Reviews', 'Doctors', 'MedicalFacilities', 'Appointments', 'Vaccinations', 'Collections', 'CollectibleItems', 'Gardens', 'PlantSpecies', 'Plantings', 'PlantCareSchedules', 'PlantCareLogs', 'Medications', 'PersonMedications', 'MedicationDoses', 'MedicalConditions', 'HealthMeasurements', 'Workouts', 'SleepLog', 'Recipes', 'RecipeIngredients', 'MealPlans', 'PlannedMeals', 'PantryItems', 'ShoppingLists', 'ShoppingListItems', 'FoodLog', 'TaxReturns', 'TaxDocuments', 'HardwareModels', 'HardwareItems', 'OnlineAccounts', 'Domains', 'Websites', 'Occasions', 'GiftIdeas', 'Gifts', 'Notes', 'Trips', 'Reservations', 'ItineraryItems', 'PackingItems', 'Airports', 'FlightSegments', 'Conflicts', 'CreditScores', 'CreditReports', 'CreditFreezes', 'CreditDisputes', 'FreeOpportunities', 'FreeWins', 'IncomeSources', 'PayStubs', 'LoanDetails', 'NutritionTargets', 'DentalTreatments', 'CareRoutines', 'CareProducts', 'GroomingVisits', 'CopingTools', 'GovernmentBodies', 'Laws', 'Rights', 'CourtCases', 'Elections', 'Candidates', 'Attractions', 'LibraryCards', 'LibraryLoans', 'Datasets', 'Venues', 'Creators', 'RadioStations', 'Shows', 'Specials', 'LocalRules', 'Permits', 'LocalServices', 'CommunityGroups', 'HistoricPlaces', 'HistoryNotes', 'LocalEvents', 'Species', 'Sightings', 'Bookmarks', 'SoftwareProducts', 'SoftwareLicenses', 'SoftwareVersions', 'SoftwareInstallations'];
ORDER.push(...SPEC_SYNC_ORDER.filter((t) => !ORDER.includes(t)));
