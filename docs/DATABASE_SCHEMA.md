# Database schema

Made from `backend/app/schema.py` by `tools/make_docs.py`. 30 collections. MongoDB itself refuses a record that breaks these rules (`validationLevel: strict`), not only the server. **R** = required.

`python -m scripts.init_db` (in `backend`) creates or updates collections, rules and indexes. It never deletes a record.

## users

| Field | Type | R | Rules |
|---|---|---|---|
| email | string | R | 5 to 254; pattern `^[^@\s]+@[^@\s]+\.[^@\s]+$` |
| phone | string |  | pattern `^\+92[0-9]{10}$` (may be empty) |
| passwordHash | string | R | 50 to 200; pattern `^\$2[aby]\$` |
| role | string | R | `citizen`, `lawyer`, `admin` |
| status | string | R | `pending_verification`, `active`, `suspended`, `deactivated` |
| fullName | string | R | 2 to 100 |
| city | string |  | 0 to 60 (may be empty) |
| preferredLanguage | string |  | `en`, `ur` (may be empty) |
| avatarDocumentId | objectId |  |  (may be empty) |
| googleId | string |  | 0 to 64 (may be empty) |
| twoFactor | object |  |  (may be empty) |
| passwordSet | bool |  |  (may be empty) |
| emailVerifiedAt | date |  |  (may be empty) |
| phoneVerifiedAt | date |  |  (may be empty) |
| security | object | R | {failedLoginCount, lockedUntil, lastLoginAt, passwordChangedAt, mustChangePassword, tokenVersion} |
| mutedCategories | array |  | list of string: `case_updates`, `lawyer_responses`, `documents`, `requests`, `verification`, `system` |
| deletedAt | date |  |  (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `uniq_email` (email, unique); `uniq_phone` (phone, unique); `uniq_google` (googleId, unique); `role_status_created` (role, status, createdAt)

## lawyers

| Field | Type | R | Rules |
|---|---|---|---|
| userId | objectId | R |  |
| barCouncil | string | R | `Pakistan Bar Council`, `Islamabad Bar Council`, `Punjab Bar Council`, `Sindh Bar Council`, `KP Bar Council`, `Balochistan Bar Council` |
| enrolmentNo | string | R | 3 to 40; pattern `^[A-Za-z0-9/\-]+$` |
| practiceAreas | array | R | list of string: `property`, `family` |
| specialization | string |  | 0 to 80 (may be empty) |
| experienceYears | int | R | 0 to 70 |
| city | string | R | 2 to 60 |
| languages | array |  | list of string: 2 to 30 |
| consultationFee | object |  | {amount, currency} |
| feeRange | object |  |  (may be empty) |
| bio | string |  | 0 to 1500 (may be empty) |
| officeAddress | string |  | 0 to 200 (may be empty) |
| isListed | bool |  |  |
| acceptingRequests | bool |  |  |
| availability | object |  |  (may be empty) |
| verificationStatus | string | R | `pending`, `documents_requested`, `approved`, `rejected`, `suspended` |
| verifiedAt | date |  |  (may be empty) |
| ratingAvg | int/long/double/decimal | R | 0 to 5 |
| reviewCount | int | R | at least 0 |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `uniq_user` (userId, unique); `uniq_enrolment` (barCouncil, enrolmentNo, unique); `listing` (verificationStatus, city, ratingAvg); `area_status` (practiceAreas, verificationStatus)

## administrators

| Field | Type | R | Rules |
|---|---|---|---|
| userId | objectId | R |  |
| roleCode | string | R | `super_admin`, `admin` |
| permissions | array | R | list of string: 3 to 60; pattern `^[a-z_]+\.[a-z_]+$` |
| status | string | R | `active`, `inactive` |
| createdBy | objectId |  |  (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `uniq_user` (userId, unique)

## roles

| Field | Type | R | Rules |
|---|---|---|---|
| code | string | R | 3 to 40; pattern `^[a-z_]+$` |
| name | string | R | 3 to 60 |
| description | string |  | 0 to 300 (may be empty) |
| portal | string |  | `user`, `lawyer`, `admin` |
| permissions | array | R | list of string |
| isSystem | bool | R |  |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `uniq_code` (code, unique)

## permissions

| Field | Type | R | Rules |
|---|---|---|---|
| code | string | R | 3 to 60; pattern `^[a-z_]+\.[a-z_]+$` |
| module | string | R | 2 to 30 |
| action | string | R | 2 to 30 |
| label | string | R | 2 to 80 |
| superAdminOnly | bool | R |  |
| createdAt | date | R |  |

Indexes: `uniq_code` (code, unique)

## cases

| Field | Type | R | Rules |
|---|---|---|---|
| caseNumber | string | R | 6 to 20; pattern `^PK-[0-9]{4,}$` |
| ownerId | objectId | R |  |
| lawyerId | objectId |  |  (may be empty) |
| conversationId | objectId |  |  (may be empty) |
| clientRequestId | string |  | 0 to 64 (may be empty) |
| title | string | R | 5 to 160 |
| legalArea | string | R | `property`, `family` |
| topic | string |  | 0 to 80 (may be empty) |
| facts | string |  | 0 to 5000 (may be empty) |
| status | string | R | `submitted`, `under_review`, `lawyer_assigned`, `in_progress`, `resolved`, `closed` |
| statusHistory | array | R | list of {status, note, byUserId, at} |
| checklist | array |  | list of {item, isAvailable} |
| closedAt | date |  |  (may be empty) |
| deletedAt | date |  |  (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `uniq_case_number` (caseNumber, unique); `owner_recent` (ownerId, updatedAt); `lawyer_status_recent` (lawyerId, status, updatedAt); `status_created` (status, createdAt); `uniq_form_submission` (ownerId, clientRequestId, unique)

## case_documents

| Field | Type | R | Rules |
|---|---|---|---|
| ownerId | objectId | R |  |
| caseId | objectId |  |  (may be empty) |
| purpose | string |  | `personal`, `case`, `chat`, `verification`, `ai_analysis` |
| fileName | string | R | 1 to 200 |
| mimeType | string | R | `application/pdf`, `image/jpeg`, `image/png`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain` |
| sizeBytes | int/long | R | 1 to 5242880 |
| sha256 | string | R | 64 to 64; pattern `^[a-f0-9]{64}$` |
| storage | object | R | {provider, key, encrypted} |
| sharedWith | array |  | list of {conversationId, userId, sharedAt} |
| analysisStatus | string |  | `none`, `pending`, `completed`, `failed` |
| category | string |  | `rent_agreement`, `sale_deed`, `sale_agreement`, `property_agreement`, `marriage`, `divorce`, `family_dispute`, `inheritance`, `power_of_attorney`, `affidavit`, `legal_notice`, `court_order`, `fir`, `other` (may be empty) |
| categoryBy | string |  | `rules`, `user` (may be empty) |
| deletedAt | date |  |  (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `owner_recent` (ownerId, deletedAt, createdAt); `case` (caseId); `shared_with_user` (sharedWith.userId)

## complaints

| Field | Type | R | Rules |
|---|---|---|---|
| number | string | R | 5 to 20; pattern `^CP-[0-9]+$` |
| userId | objectId | R |  |
| userRole | string | R | `citizen`, `lawyer` |
| lawyerId | objectId |  |  (may be empty) |
| kind | string | R | `lawyer`, `account`, `technical`, `legal_content`, `privacy`, `payment`, `other` |
| subject | string | R | 5 to 120 |
| body | string | R | 15 to 3000 |
| status | string | R | `open`, `in_progress`, `resolved`, `closed` |
| replies | array | R | list of {from, byId, text, at} |
| handledBy | objectId |  |  (may be empty) |
| closedAt | date |  |  (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `uniq_number` (number, unique); `user_recent` (userId, createdAt); `status_recent` (status, createdAt)

## server_errors

| Field | Type | R | Rules |
|---|---|---|---|
| requestId | string | R | 8 to 40 |
| method | string | R | 3 to 10 |
| path | string | R | 1 to 200 |
| error | string | R | 1 to 200 |
| at | date | R |  |
| expiresAt | date | R |  |

Indexes: `recent` (at); `ttl_expire` (expiresAt, deletes itself)

## document_analyses

| Field | Type | R | Rules |
|---|---|---|---|
| documentId | objectId | R |  |
| ownerId | objectId | R |  |
| source | string | R | `file`, `scan` |
| payload | binData | R |  |
| encrypted | bool | R |  |
| generator | object | R |  |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `uniq_document` (documentId, unique); `owner` (ownerId)

## appointments

| Field | Type | R | Rules |
|---|---|---|---|
| lawyerId | objectId | R |  |
| citizenId | objectId | R |  |
| caseId | objectId |  |  (may be empty) |
| conversationId | objectId |  |  (may be empty) |
| scheduledAt | date | R |  |
| durationMinutes | int | R | 15 to 240 |
| mode | string | R | `online`, `in_person`, `phone` |
| status | string | R | `requested`, `confirmed`, `completed`, `cancelled`, `no_show` |
| notes | string |  | 0 to 1000 (may be empty) |
| cancelledBy | objectId |  |  (may be empty) |
| cancelReason | string |  | 0 to 500 (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `lawyer_date` (lawyerId, scheduledAt); `citizen_date` (citizenId, scheduledAt); `no_double_booking` (lawyerId, scheduledAt, unique)

## conversations

| Field | Type | R | Rules |
|---|---|---|---|
| citizenId | objectId | R |  |
| lawyerId | objectId | R |  |
| participants | array | R | list of objectId |
| status | string | R | `pending`, `accepted`, `declined`, `cancelled`, `closed` |
| problem | string | R | 15 to 2000 |
| source | string | R | `ai_chat`, `find_lawyer`, `profile` |
| caseId | objectId |  |  (may be empty) |
| preferredMode | string |  | `online`, `in_person`, `phone` (may be empty) |
| preferredTime | string |  | 0 to 80 (may be empty) |
| consent | object | R | {sharedItems, grantedAt, revokedAt} |
| declineReason | string |  | 0 to 500 (may be empty) |
| acceptedAt | date |  |  (may be empty) |
| lastMessageAt | date |  |  (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `participant_recent` (participants, updatedAt); `lawyer_inbox` (lawyerId, status, createdAt); `one_open_request_per_lawyer` (citizenId, lawyerId, unique)

## messages

| Field | Type | R | Rules |
|---|---|---|---|
| conversationId | objectId | R |  |
| senderId | objectId | R |  |
| body | string | R | 0 to 4000 |
| attachments | array |  | list of {documentId, fileName} |
| readAt | date |  |  (may be empty) |
| createdAt | date | R |  |

Indexes: `conversation_time` (conversationId, createdAt)

## ai_sessions

| Field | Type | R | Rules |
|---|---|---|---|
| userId | objectId | R |  |
| userRole | string |  | `citizen`, `lawyer` (may be empty) |
| mode | string | R | `agent`, `chat` |
| title | string | R | 1 to 120 |
| legalArea | string |  | `property`, `family` (may be empty) |
| topic | string |  | 0 to 80 (may be empty) |
| caseId | objectId |  |  (may be empty) |
| status | string | R | `active`, `archived` |
| messageCount | int | R | at least 0 |
| lastMessageAt | date |  |  (may be empty) |
| uiState | object |  |  (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `owner_recent` (userId, status, updatedAt)

## ai_messages

| Field | Type | R | Rules |
|---|---|---|---|
| sessionId | objectId | R |  |
| userId | objectId | R |  |
| role | string | R | `user`, `assistant` |
| content | string | R | 0 to 20000 |
| citations | array |  | list of {act, section, quote} |
| attachments | array |  | list of objectId |
| display | object |  |  (may be empty) |
| agentRun | object |  |  (may be empty) |
| feedback | object |  |  (may be empty) |
| createdAt | date | R |  |

Indexes: `session_time` (sessionId, createdAt)

## legal_analyses

| Field | Type | R | Rules |
|---|---|---|---|
| userId | objectId | R |  |
| documentId | objectId | R |  |
| sessionId | objectId |  |  (may be empty) |
| caseId | objectId |  |  (may be empty) |
| status | string | R | `pending`, `completed`, `failed` |
| extractionMethod | string |  | `text_layer`, `ocr`, `none` (may be empty) |
| applicableSections | array |  | list of {act, section, heading, reason, matchScore} |
| summary | string |  | 0 to 3000 (may be empty) |
| generator | object |  |  (may be empty) |
| failureReason | string |  | 0 to 500 (may be empty) |
| completedAt | date |  |  (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `owner_recent` (userId, createdAt); `document` (documentId)

## payments

| Field | Type | R | Rules |
|---|---|---|---|
| reference | string | R | 8 to 40; pattern `^PAY-[A-Z0-9\-]+$` |
| payerId | objectId | R |  |
| payeeLawyerId | objectId |  |  (may be empty) |
| purpose | string | R | `consultation`, `appointment`, `subscription` |
| serviceRef | object |  |  (may be empty) |
| amountMinor | int/long | R | at least 1 |
| currency | string | R | `PKR` |
| provider | string | R | `jazzcash`, `easypaisa`, `payfast`, `bank_transfer`, `offline` |
| providerTxnId | string |  | 0 to 100 (may be empty) |
| status | string | R | `initiated`, `pending`, `succeeded`, `failed`, `cancelled`, `refunded`, `partially_refunded` |
| statusHistory | array | R | list of {status, at, source, note} |
| refunds | array |  | list of {amountMinor, reason, status, providerRefundId, createdAt} |
| failureReason | string |  | 0 to 300 (may be empty) |
| paidAt | date |  |  (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `uniq_reference` (reference, unique); `uniq_provider_txn` (provider, providerTxnId, unique); `payer_recent` (payerId, createdAt); `one_live_payment_per_service` (payerId, serviceRef.id, unique); `payee_status_recent` (payeeLawyerId, status, createdAt)

## subscriptions

| Field | Type | R | Rules |
|---|---|---|---|
| userId | objectId | R |  |
| planCode | string | R | `free`, `lawyer_basic`, `lawyer_pro` |
| status | string | R | `trialing`, `active`, `past_due`, `cancelled`, `expired` |
| provider | string |  | `jazzcash`, `easypaisa`, `payfast`, `bank_transfer`, `offline` (may be empty) |
| providerSubscriptionId | string |  | 0 to 100 (may be empty) |
| currentPeriodStart | date |  |  (may be empty) |
| currentPeriodEnd | date |  |  (may be empty) |
| cancelAt | date |  |  (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `user_status` (userId, status); `one_live_subscription` (userId, unique)

## notifications

| Field | Type | R | Rules |
|---|---|---|---|
| recipientId | objectId | R |  |
| category | string | R | `case_updates`, `lawyer_responses`, `documents`, `requests`, `verification`, `system` |
| title | string | R | 1 to 160 |
| body | string |  | 0 to 1000 (may be empty) |
| link | string |  | 0 to 300; pattern `^/` (may be empty) |
| readAt | date |  |  (may be empty) |
| createdAt | date | R |  |

Indexes: `inbox` (recipientId, readAt, createdAt)

## reviews

| Field | Type | R | Rules |
|---|---|---|---|
| lawyerId | objectId | R |  |
| citizenId | objectId | R |  |
| conversationId | objectId | R |  |
| rating | int | R | 1 to 5 |
| comment | string |  | 0 to 1000 (may be empty) |
| isHidden | bool | R |  |
| hiddenBy | objectId |  |  (may be empty) |
| hiddenReason | string |  | 0 to 300 (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `one_review_per_consultation` (conversationId, unique); `lawyer_visible` (lawyerId, isHidden, createdAt)

## audit_logs

| Field | Type | R | Rules |
|---|---|---|---|
| actorId | objectId |  |  (may be empty) |
| actorRole | string |  | 0 to 20 (may be empty) |
| action | string | R | 3 to 60 |
| category | string | R | `auth`, `user`, `lawyer`, `admin`, `case`, `document`, `conversation`, `appointment`, `payment`, `ai`, `system` |
| targetType | string |  | 0 to 40 (may be empty) |
| targetId | string |  | 0 to 60 (may be empty) |
| details | object/string |  |  (may be empty) |
| ip | string |  | 0 to 64 (may be empty) |
| userAgent | string |  | 0 to 300 (may be empty) |
| createdAt | date | R |  |

Indexes: `recent` (createdAt); `actor_recent` (actorId, createdAt); `category_recent` (category, createdAt); `target` (targetType, targetId)

## lawyer_verifications

| Field | Type | R | Rules |
|---|---|---|---|
| lawyerId | objectId | R |  |
| status | string | R | `submitted`, `approved`, `rejected`, `documents_requested`, `suspended` |
| documents | array | R | list of {kind, documentId} |
| decisions | array | R | list of {decision, reason, adminId, adminRole, at} |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `lawyer_recent` (lawyerId, createdAt); `queue` (status, createdAt); `one_open_application` (lawyerId, unique); `decided_by` (decisions.adminId)

## auth_tokens

| Field | Type | R | Rules |
|---|---|---|---|
| userId | objectId | R |  |
| purpose | string | R | `refresh`, `verify_account`, `reset_password`, `registration_upload` |
| tokenHash | string | R | 64 to 64; pattern `^[a-f0-9]{64}$` |
| familyId | string |  | 0 to 64 (may be empty) |
| attempts | int |  | at least 0 (may be empty) |
| expiresAt | date | R |  |
| usedAt | date |  |  (may be empty) |
| revokedAt | date |  |  (may be empty) |
| userAgent | string |  | 0 to 300 (may be empty) |
| createdAt | date | R |  |

Indexes: `uniq_hash` (tokenHash, unique); `user_purpose` (userId, purpose); `family` (familyId); `ttl_expire` (expiresAt, deletes itself)

## platform_settings

| Field | Type | R | Rules |
|---|---|---|---|
| _id | string | R | `platform` |
| citizenSignup | bool |  |  |
| lawyerSignup | bool |  |  |
| maintenance | bool |  |  |
| updatedBy | objectId |  |  (may be empty) |
| updatedAt | date |  |  |

## case_notes

| Field | Type | R | Rules |
|---|---|---|---|
| caseId | objectId | R |  |
| lawyerId | objectId | R |  |
| body | string | R | 1 to 2000 |
| createdAt | date | R |  |

Indexes: `case_lawyer_recent` (caseId, lawyerId, createdAt)

## legal_sources

| Field | Type | R | Rules |
|---|---|---|---|
| title | string | R | 5 to 200 |
| type | string | R | `Act`, `Ordinance`, `Rules`, `Judgment`, `Constitution`, `Code`, `Order` |
| year | int | R | 1800 to 2100 |
| legalArea | string | R | `property`, `family`, `general` |
| officialUrl | string | R | 10 to 500; pattern `^https://` |
| status | string | R | `awaiting_review`, `verified`, `retired` |
| sectionCount | int | R | at least 0 |
| appliesIn | string |  | `punjab`, `islamabad`, `sindh`, `kp`, `balochistan`, `pakistan`, `punjab_version` (may be empty) |
| version | int |  | at least 1 (may be empty) |
| textDate | string |  | pattern `^\d{4}-\d{2}-\d{2}$` (may be empty) |
| note | string |  | 0 to 600 (may be empty) |
| amendments | array |  | list of {law, year} |
| addedBy | objectId |  |  (may be empty) |
| verifiedBy | objectId |  |  (may be empty) |
| verifiedAt | date |  |  (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `uniq_title_year` (title, year, unique); `library` (status, legalArea, title)

## legal_sections

| Field | Type | R | Rules |
|---|---|---|---|
| sourceId | objectId | R |  |
| sectionNo | string | R | 1 to 40 |
| heading | string |  | 0 to 300 (may be empty) |
| text | string | R | 1 to 20000 |
| chunkIndex | int |  | at least 0 (may be empty) |
| vectorId | string |  | 0 to 80 (may be empty) |
| page | int |  | at least 1 (may be empty) |
| createdAt | date | R |  |
| updatedAt | date | R |  |

Indexes: `uniq_section_chunk` (sourceId, sectionNo, chunkIndex, unique); `text_search` (heading, text)

## legal_source_versions

| Field | Type | R | Rules |
|---|---|---|---|
| sourceId | objectId | R |  |
| version | int | R | at least 1 |
| textDate | string |  |  (may be empty) |
| wasVerified | bool |  |  (may be empty) |
| reason | string |  | 0 to 300 (may be empty) |
| sections | array | R | list of {no, heading, text, page} |
| replacedBy | objectId |  |  (may be empty) |
| replacedAt | date | R |  |

Indexes: `uniq_source_version` (sourceId, version, unique)

## rate_limits

| Field | Type | R | Rules |
|---|---|---|---|
| _id | string | R | 64 to 64 |
| n | int/long | R | at least 1 |
| expiresAt | date | R |  |

Indexes: `ttl_expire` (expiresAt, deletes itself)

## counters

| Field | Type | R | Rules |
|---|---|---|---|
| _id | string | R |  |
| seq | int/long | R | at least 0 |
