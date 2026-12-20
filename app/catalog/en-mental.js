// Seymour's words, English (US): Mental (Health; Round 3, December 17), loaded with
// its screen (app/words.js). Its tabs from another module bring that module's field and option words.

import medical from './en-medical.js';

/** Another module's field, option and chip words, as this module's. @param {Record<string, any>} words @param {string} from */
const remap = (words, from) => Object.fromEntries(Object.entries(words).filter(([k]) => /^(f|o|chip)\./.test(k.slice(from.length)) && k.startsWith(from)).map(([k, v]) => [`frame.mental.${k.slice(from.length)}`, v]));

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  ...remap(medical, 'frame.medical.'),
  'frame.mental.sub': { zero: 'No coping plan yet.', one: '1 thing in your coping plan.', other: '{n} things in your coping plan.' },
  'frame.mental.subEmpty': 'Free help any time, your therapists and a coping plan.',
  'frame.mental.tab.help': 'Get help now',
  'frame.mental.tab.coping': 'Coping plan',
  'frame.mental.add.coping': 'Add to your plan',
  'frame.mental.edit.coping': 'Change it',
  'frame.mental.empty.coping.title': 'Nothing in your plan yet',
  'frame.mental.empty.coping.text': 'Write down what helps while you feel okay: warning signs to notice, things that calm you, people and lines to reach. It will be here when it’s hard to think.',
  'frame.mental.f.CopingToolsName': 'What helps',
  'frame.mental.f.CopingToolsName.hint': 'Such as a walk outside, box breathing, or calling my sister.',
  'frame.mental.f.ToolType': 'Kind',
  'frame.mental.o.ToolType.Warning Sign': 'A warning sign to notice',
  'frame.mental.o.ToolType.Calming': 'Calming',
  'frame.mental.o.ToolType.Movement': 'Movement',
  'frame.mental.o.ToolType.Distraction': 'Distraction',
  'frame.mental.o.ToolType.Grounding': 'Grounding',
  'frame.mental.o.ToolType.Reach Out': 'Someone to reach out to',
  'frame.mental.o.ToolType.Professional': 'A professional or line to call',
  'frame.mental.o.ToolType.Safe Place': 'A safe place to go',
  'frame.mental.o.ToolType.Other': 'Other',
  'frame.mental.o.ToolType.Reason to Live': 'A reason to live',
  'frame.mental.f.Steps': 'How',
  'frame.mental.f.Steps.hint': 'The steps, a phone number, or what to say. Written now, ready when it’s hard to think.',
  'frame.mental.f.HelpfulRating': 'How much it helps',
  'frame.mental.f.HelpfulRating.hint': '1 to 5.',
  'frame.mental.m.HelpfulRating': 'Helps {v} of 5',
  'frame.mental.tab.doctors': 'Therapists',
  'frame.mental.add.doctors': 'Add a therapist',
  'frame.mental.edit.doctors': 'Change therapist',
  'frame.mental.empty.doctors.title': 'No therapists yet',
  'frame.mental.empty.doctors.text': 'Add your therapist, counselor or psychiatrist. Medical shows them too.',
  'frame.mental.tab.appointments': 'Sessions',
  'frame.mental.add.appointments': 'Add a session',
  'frame.mental.edit.appointments': 'Change session',
  'frame.mental.empty.appointments.title': 'No sessions yet',
  'frame.mental.empty.appointments.text': 'Add your therapy sessions and appointments.',
  'frame.mental.tab.conditions': 'Conditions',
  'frame.mental.add.conditions': 'Add a condition',
  'frame.mental.edit.conditions': 'Change condition',
  'frame.mental.empty.conditions.title': 'No conditions',
  'frame.mental.empty.conditions.text': 'Add a condition you live with, such as anxiety or depression, with who diagnosed it. Medical shows it too.',
  'frame.mental.tab.mood': 'Mood',
  // BEGIN forms pass (scripts/spec-app.mjs from design/everything/specs/forms.js; do not edit by hand)
  "frame.mental.f.WhenToUse": "When it helps",
  "frame.mental.f.Minutes": "Takes",
  "frame.mental.f.SourceURL": "Where it came from",
  // END forms pass
};
