
import { Member, WeeklyContest, Activity } from '../types';

export const committee = {
  patrons: [
    { name: "Professor Dr. Mohammad Raknuzzaman", role: "Chief Patron", designation: "Vice-Chancellor, JSTU" },
    { name: "Professor Dr. Mohammad Musharof Hossain", role: "Chief Patron", designation: "Pro-Vice Chancellor, JSTU" }
  ],
  moderators: [
    { name: "Sujit Roy", role: "Moderator", designation: "Chairman, Department of CSE" },
    { name: "Mohammad Hasan", role: "Moderator", designation: "Assistant Professor, Department of CSE" }
  ],
  executive: [
    { name: "Md Mehedi Hasan Rifat", role: "President" },
    { name: "Md. Tanvir Ahmed", role: "Vice President (Programming)" },
    { name: "Nymur Rahaman Durjoy", role: "Vice President (Organizing)" },
    { name: "Shahariar Islam Sakib", role: "General Secretary" },
    { name: "Debbroto Kumar Karmokar", role: "Program Secretary" },
    { name: "Md Ashadujjaman Shihab", role: "Assistant Program Secretary" },
    { name: "Md. Abidur Rahman", role: "Finance Secretary" },
    { name: "Md Younus", role: "Publication" },
    { name: "Md. Fizur Rahman Fahim", role: "Organizing Secretary" },
    { name: "Moynul Hasan Nakib", role: "Assistant Organizing Secretary" },
    { name: "Maysha Mustafa, Mehzabin Rahman", role: "Marketing Secretary" },
    { name: "Robiul Sunny Emon", role: "Secretary Development" },
    { name: "Md Robiul Islam", role: "Secretary Graphics" },
    { name: "Md. Shah Newaz Ahmed Akash", role: "Secretary Management" },
    { name: "Nadia Nasrin Mukti, Moury Roy", role: "Executive Member" }
  ]
};

export const members: Member[] = [];

export const weeklyContests: WeeklyContest[] = [];

export const activities: Activity[] = [];
