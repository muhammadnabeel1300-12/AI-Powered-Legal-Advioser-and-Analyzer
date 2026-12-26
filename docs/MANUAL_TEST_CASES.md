# Manual test cases

Start the test environment with `start-test-env.bat` and use the accounts in `TEST_ACCOUNTS_AND_ACCESS.md`. Never test with real accounts or on the live website.

"Automatic" says which automatic test already covers a case. Write your own result (Passed, Failed, Blocked, Not Tested) in the last column and put each fault in [the bug register](../qa/BUG_REGISTER.csv).

| No. | Area | Case | Before | Steps | Expected | Automatic | Result |
|---|---|---|---|---|---|---|---|
| TC-01 | Accounts | Sign up as citizen | none | Create Your Account, fill in all fields, accept the terms | Account made, login works | flows |  |
| TC-02 | Accounts | Weak password | none | Sign up with password `abc` | Reason under the field, no account | unit, API |  |
| TC-03 | Accounts | Address already used | an account exists | Sign up again with the same email | Told that an account already exists | API |  |
| TC-04 | Accounts | Wrong password five times | an account exists | Enter a wrong password five times, then the right one | Locked for 15 minutes | server |  |
| TC-05 | Accounts | Administrator on the normal login | none | Log in at `/login` with an administrator | Refused | server |  |
| TC-06 | Accounts | Forgot password | test environment | Forgot Password, enter the code shown, set a new one | Old password refused, new one works | server |  |
| TC-07 | Accounts | Protected page without login | logged out | Open `/admin/users` | Login page opens | browser |  |
| TC-08 | Accounts | Suspended account | `bilal.ahmed@example.com` | Log in | Refused with a reason | server |  |
| TC-09 | Super Admin | Starting password notice | fresh Super Admin | Log in | Notice asks for a new password until it is changed | browser |  |
| TC-10 | Super Admin | Two-factor login | Super Admin | Settings, Security, turn on, scan, enter the code, log in again | Code is asked; wrong code refused | browser |  |
| TC-11 | Super Admin | Recovery code | two-factor is on | Log in with a recovery code, then use it again | Works once | browser |  |
| TC-12 | Super Admin | Limited administrator | `maryam@example.com` | Open a page without permission by typing its address | Access denied page | server, pages |  |
| TC-13 | Assistant | Question on rent | verified laws, logged in as citizen | Ask "My landlord wants me to leave the shop", choose Punjab | Sections of the Punjab rent law with quote and link | server |  |
| TC-14 | Assistant | Roman Urdu | verified laws, logged in as citizen | Ask "makan malik kiraya barha raha hai" | Rent sections | server |  |
| TC-15 | Assistant | Other subject | verified laws, logged in as citizen | Ask about cricket | Says that nothing fits | server, API |  |
| TC-16 | Assistant | Unverified law | PPC is not verified | Ask "section 420 ppc" | Says it is not available, shows no other law instead | server |  |
| TC-17 | Laws | Filter and search | verified laws, logged in as citizen | View Laws, choose Property and Sindh, search inside for "notice" | Only fitting laws, quotes shown | unit, browser |  |
| TC-18 | Laws | Replace a text | administrator | Replace the text, read the file, save | Preview first; law waits for review; old text under versions | browser |  |
| TC-19 | Laws | Unverified law is hidden | a law waits for review | Open View Laws as citizen | Law is not listed | browser |  |
| TC-20 | Documents | Upload allowed types | logged in as citizen | Upload PDF, DOCX, TXT, JPG | All listed | browser |  |
| TC-21 | Documents | Disguised program | logged in as citizen | Rename an `.exe` to `.pdf` and upload | Refused with a reason | browser |  |
| TC-22 | Documents | Too large | logged in as citizen | Upload a file over 4 MB | Refused before sending | unit |  |
| TC-23 | Documents | Analyse an agreement | logged in as citizen | Open a rent agreement, Analyse document | Type, dates, people, amounts, missing points with page | browser |  |
| TC-24 | Documents | Read a photo | logged in as citizen | Analyse a clear photo of printed English text | Text is read in the browser, points shown | browser |  |
| TC-25 | Documents | Question without answer | logged in as citizen | Ask something that is not in the document | Says that it found nothing | browser |  |
| TC-26 | Documents | File of another person | two citizens | Open the address of the other one's file | Not found | server, API |  |
| TC-27 | Documents | Take back consent | a shared file | End the sharing, open the file as lawyer | Refused | server |  |
| TC-28 | Lawyers | Register | none | Lawyer registration with licence papers | Waits for approval, not in Find a Lawyer | flows |  |
| TC-29 | Lawyers | Approve | administrator | Approve the application | Lawyer appears and is told | flows |  |
| TC-30 | Lawyers | Reject and suspend | administrator | Suspend an approved lawyer | Cannot act for clients any more | server |  |
| TC-31 | Requests | Book a consultation | approved lawyer | Send a request with consent | Chat stays closed until accepted | flows |  |
| TC-32 | Requests | Chat | request accepted | Send messages from both sides | Both see them | flows |  |
| TC-33 | Cases | New case | logged in as citizen | Create a case | Has a number and is listed | flows |  |
| TC-34 | Cases | Private note | lawyer with a client | Write a note, open the case as citizen | Citizen does not see it | flows |  |
| TC-35 | Complaints | Send and answer | citizen and administrator | Send a complaint, answer it | Citizen sees the answer without the administrator's name | browser |  |
| TC-36 | Admin | Documents overview | administrator | Open the overview | Numbers and types, no names or content | browser |  |
| TC-37 | Admin | System page | administrator | Open System, check the records | Database, sizes and errors shown | browser |  |
| TC-38 | Privacy | Download and delete my data | logged in as citizen | Settings, download my data, delete the account | File with the data; login no longer works | API, server |  |
| TC-39 | Layout | Phone | width 375 | Open the main pages | No sideways scroll, menu works | browser |  |
| TC-40 | Layout | Server is off | stop the server | Open the website | Clear "not available" page | not automatic |  |
| TC-41 | AI Legal Chat, both portals | Send and answer | logged in, verified laws | Open AI Legal Chat, ask "My landlord wants me to leave the shop", choose Punjab | Own bubble, loading sign, sections quoted, time under each message | browser |  |
| TC-42 | AI Legal Chat, both portals | New Chat and history | one conversation exists | New Chat, ask another question | Both conversations in Chat history, newest first | browser |  |
| TC-43 | AI Legal Chat, both portals | Continue | one conversation exists | Open it from the history, ask again | New answer below the old ones | browser |  |
| TC-44 | AI Legal Chat, both portals | Kept after logout | one conversation exists | Log out, log in, open AI Legal Chat | The whole conversation is there | browser |  |
| TC-45 | AI Legal Chat, both portals | Rename, search, delete | two conversations | Rename one, search for it, delete it | Found by the new name, then gone | browser |  |
| TC-46 | AI Legal Chat, both portals | Other person's conversation | one citizen and one lawyer conversation | Open the address of the other person's conversation | "This conversation is not in your account" | browser |  |
| TC-47 | AI Legal Chat, both portals | Lost connection | logged in | Cut the connection, ask, connect again, Try again | Question is kept and answered | browser |  |
| TC-48 | AI Legal Chat, both portals | Phone, tablet, laptop | one conversation exists | Open the page at 375, 820 and 1100 | No sideways scroll, history opens on a phone | browser |  |
| TC-49 | AI Legal Chat | Lawyer not approved yet | lawyer waiting for approval | Open AI Legal Chat | "Your licence is being checked", the server refuses too | browser, server |  |
