# OnBoard

OnBoard is a job portal and applicant tracking system. Recruiters post jobs and review candidates. Job seekers keep a private resume library, compare different versions against a posting, apply once per job and follow their application status.

## Run locally

Use Node.js 22 with MongoDB Atlas or a local MongoDB service. Run `npm run setup` once from the project root to install dependencies and create `server/.env`. Setup preserves existing settings.

### Connect to MongoDB Atlas

1. Sign in to [Atlas](https://cloud.mongodb.com/) and select a cluster or [create a free cluster](https://www.mongodb.com/docs/atlas/tutorial/deploy-free-tier-cluster/).
2. Under **Connect**, add your current public IP address and create a database user with `readWrite` access to `onboard`. A deployed backend also needs its outgoing IP address on the Atlas access list.
3. Choose **Drivers** and **Node.js**. Copy the [Atlas URI](https://www.mongodb.com/docs/atlas/driver-connection/) into the `MONGO_URI` line of the ignored `server/.env` file. Use your actual database credentials and cluster hostname. Add `onboard` after the slash and before the question mark. Preserve the options Atlas supplied. [Percent-encode reserved characters](https://www.mongodb.com/docs/manual/reference/connection-string-formats/) in the credentials.

```dotenv
MONGO_URI=mongodb+srv://DB_USER:DB_PASSWORD@CLUSTER_HOST/onboard?retryWrites=true&w=majority
```

4. Restart OnBoard and look for `MongoDB Connected`. To inspect the data, open [Compass](https://www.mongodb.com/docs/atlas/compass-connection/), select **Add New Connection**, and paste only the URI, without the `MONGO_URI=` prefix. Click **Connect**. Register a test account, refresh Compass, and expand **onboard**.

Changing the URI directs new records, including resume PDFs, to Atlas. Existing local data stays on your machine unless migrated separately. Keep the URI private.

### Start the website

```bash
npm start
```

Open [OnBoard](http://localhost:5000) and choose **Sign up**. Select either **Recruiter** or **Job seeker**. Existing accounts keep recruiter access. Existing job configurations stay private until the owner publishes them.

### Try both roles

1. Sign in as a recruiter. Choose **Post a job** and enter the title, company, location, salary and description. Upload optional benchmark PDFs or skip to the criteria builder. Enter skills separated by commas and select **Publish job**.
2. In a private window, create a separate job seeker account. In **My resumes**, upload different PDF versions. You can rename, download or remove them.
3. Under **Find jobs**, search by title, company, location or skill. Select **Apply now** to compare resumes. The suggested resume has the fewest missing must-have skills, with higher match scores breaking ties. Confirm your name and email before submitting.
4. In the recruiter window, go to **My jobs** and open **View applicants**. Select a candidate to download the submitted PDF or change their hiring stage. The dashboard also supports manual imports through **Add candidate**.
5. Open **Applications** in the job seeker window. Use **Refresh** to see a later status change. Closing a posting stops new applications and retains prior submissions.

Use separate browser profiles or a private window to test two roles at once. Tabs in a single browser profile share a login.

### Optional local database

To inspect the local database on Windows, start the MongoDB service with `Start-Service -Name MongoDB` in an administrator PowerShell window. In Compass, click **Add New Connection**, paste `mongodb://127.0.0.1:27017/onboard`, and click **Connect**. Expand **onboard** to view the collections. If this is a new installation, register an account in OnBoard and refresh Compass.

### Parsing options

* **Local mode** is the default when no key is configured. It recognizes common resume headings, explicit experience statements and skills lists in text PDFs. Its results depend on the layout. Check the extracted profile against the original before using a score.
* **Gemini** is optional. To enable it for everyone, set `GEMINI_API_KEY` in `server/.env` and restart the server. This sends resume text or scanned PDFs and skill tags to Google for processing. Embedding failures fall back to exact matching. Existing local profiles are not automatically sent to Google.
* Upload PDFs up to 10 MB each and select up to 12 benchmark files per request. MongoDB stores library PDFs, submitted PDF copies, manual imports and extracted profile data. Benchmark PDFs are processed in memory. Deleting a library entry leaves any submitted copies intact.

### Development and tests

Run `npm start --prefix server` and `npm run dev --prefix client` in separate terminals for live editing. Vite proxies `/api` from port 3000 to port 5000. For a separate API host, set `VITE_API_URL` in `client/.env` before building.

Run `npm test` from the root. The API tests create and remove temporary databases on the local MongoDB service at port 27017. The tests simulate Gemini responses without making external API calls.

---

## Features

### AI-Powered Resume Parsing

OnBoard allows recruiters to upload candidate resumes in PDF format.

The system extracts structured information including:

- Candidate name
- Email
- Skills
- Years of experience
- Degree
- Field of study
- Resume summary
- Evidence supporting detected skills

Resume text is extracted using `pdf-parse`. If the PDF contains little or no extractable text, the raw PDF can be processed using Google Gemini.

---

The default weighting is:

```text
Experience → 40%
Skills     → 40%
Education  → 20%
```

Recruiters can set weights in the criteria builder or select **Tune Scoring Model** on the job's applicant dashboard. Use **Add component** for a named criterion such as Certifications or Project experience. Enter up to 30 comma-separated phrases per component. The displayed percentage is the component's weight divided by the sum of all weights. For example, adding a weight of 25 to the defaults gives the new component 20% of the total.

Each unique phrase counts equally within its component. Matching ignores case and extra spaces, including line breaks. It uses the resume text or a transcription of the scan. If the resume mentions PMP and the phrases are PMP and CISSP, the component earns 50%. Check the original PDF for context and verify any credentials separately.

The system uses the same component scores and weights for resume recommendations and submitted applications. Job seekers see match percentages and a recommended resume. The detailed skill and phrase breakdown stays in the recruiter's view.

Candidates missing a required Must-have skill can be automatically disqualified regardless of their overall score.

---

### Explainable Candidate Matching

OnBoard provides an explanation for the generated candidate score.

The system records individual skill matches and misses along with their contribution to the final score.

Candidate details can include:

* Overall score
* Experience score
* Skills score
* Education score
* Matched skills
* Missing skills
* Supporting resume evidence

This makes the candidate ranking easier to understand instead of presenting only a single score.

---

### Gold-Standard Resume Benchmarking

Recruiters can upload resumes of candidates who previously succeeded in a particular role.

OnBoard analyzes these resumes and generates a benchmark based on:

* Average years of experience
* Most common degree
* Most common field of study
* Frequently occurring skills

Skills appearing across a sufficient percentage of benchmark resumes can automatically be added to the job configuration.

Skill importance can also be derived from how frequently a skill appears among the benchmark candidates.

---

### Radar Chart

Candidate profiles can be visualized using a radar chart comparing:

* Experience
* Skills
* Education
* Field

The chart is generated by the backend and returned to the frontend.

---

### Configuration history

Saving new scoring criteria recalculates existing scores for that job. **Undo scoring change** restores the previous weights, custom components and criteria. Hiring stages stay unchanged.

---

### Duplicate Detection

When a new resume is uploaded, OnBoard checks existing candidates for possible duplicates.

Duplicate detection is performed using:

* Email
* Case-insensitive candidate name

Potential duplicates are flagged rather than silently creating duplicate candidate records.

---

### Keyword-Stuffing Detection

OnBoard can identify resumes that contain large unstructured lists of skills without sufficient supporting context.

Such resumes are flagged for recruiter review.

---

### Shared Gemini configuration

The server reads one optional `GEMINI_API_KEY` for both account types. Upload screens tell users whether Google will process their files. Keep the key in the server environment and out of the browser and version control.

---

### Recruitment pipeline

Recruiters can select New, Screening, Shortlisted, Interview, Offer, Selected or Rejected. Job seekers see New as Applied. A score never changes the hiring stage automatically.

### Candidate Leaderboard

The dashboard provides a Top Performers section showing the highest-scoring candidates.

This allows recruiters to quickly identify candidates with the strongest match scores.

---

### Job isolation

Each posting has its own candidates, leaderboard and scoring history. The recruiter can close and reopen a published job. Deletion is limited to private configurations and manual imports. Older unassigned imports are linked to the recruiter's latest existing configuration.

---

# System Architecture

```text
                         ┌──────────────────────┐
                         │      OnBoard UI      │
                         │   React + Vite       │
                         └──────────┬───────────┘
                                    │
                                    │ REST API
                                    ▼
                         ┌──────────────────────┐
                         │   Node.js + Express  │
                         │       Backend        │
                         └──────────┬───────────┘
                                    │
              ┌─────────────────────┼─────────────────────┐
              │                     │                     │
              ▼                     ▼                     ▼
       ┌─────────────┐      ┌──────────────┐      ┌──────────────┐
       │   MongoDB   │      │    Gemini    │      │  PDF Parser  │
       │  + Mongoose │      │     API      │      │  pdf-parse   │
       └─────────────┘      └──────┬───────┘      └──────────────┘
                                   │
                                   ▼
                           ┌──────────────┐
                           │  Embeddings  │
                           └──────┬───────┘
                                  │
                                  ▼
                           ┌──────────────┐
                           │   Scoring    │
                           │    Engine    │
                           └──────┬───────┘
                                  │
                                  ▼
                           Candidate Ranking
```

---

# Resume Processing Pipeline

```text
Resume PDF
    │
    ▼
PDF Text Extraction
    │
    ├─────────────── Text Available ──────────────┐
    │                                              │
    │                                              ▼
    │                                      Structured Parsing
    │
    └─────────────── Poor Extraction ─────────────┐
                                                   │
                                                   ▼
                                             Gemini Parsing
                                                   │
                                                   ▼
                                          Structured Resume Data
                                                   │
                                                   ▼
                                             Skill Extraction
                                                   │
                                                   ▼
                                             Embeddings
                                                   │
                                                   ▼
                                        Semantic Skill Matching
                                                   │
                                                   ▼
                                           Candidate Scoring
                                                   │
                                                   ▼
                                             Explanation
                                                   │
                                                   ▼
                                           Candidate Ranking
```

---

# Candidate Scoring Pipeline

```text
                    Candidate Resume
                           │
              ┌────────────┼────────────┐
              │            │            │
              ▼            ▼            ▼
         Experience      Skills     Education
              │            │            │
              │            ▼            │
              │      Semantic Match     │
              │            │            │
              └────────────┼────────────┘
                           ▼
                    Weighted Scoring
                           │
                           ▼
                  Must-Have Validation
                           │
                           ▼
                    Final Score
                           │
                           ▼
                  Candidate Ranking
```

---

# Tech Stack

## Frontend

* React 18
* Vite
* React Router
* Tailwind CSS
* Axios
* Lucide React

## Backend

* Node.js
* Express.js
* MongoDB
* Mongoose
* JSON Web Tokens
* bcryptjs
* Multer
* pdf-parse

## AI

* Google Gemini
* Gemini parsing and embedding models configurable through server environment variables
* Semantic embeddings
* Cosine similarity
* Weighted scoring
* Custom weighted criteria

---

# Project Structure

```text
OnBoard/
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   └── services/
│   └── package.json
├── server/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── utils/
│   ├── app.js
│   └── package.json
├── demo_resume/
├── screenshots/
└── README.md
```

---

# API Documentation

All API routes except registration and login require JWT authentication.

```http
Authorization: Bearer <token>
```

## Authentication

| Method | Endpoint             | Description      |
| ------ | -------------------- | ---------------- |
| POST   | `/api/auth/register` | Create account   |
| POST   | `/api/auth/login`    | Login            |
| GET    | `/api/auth/me`       | Get current user |

## Portal

Registration accepts a `role` of `recruiter` or `seeker`. The server checks role and ownership on protected routes. A job configuration with `publish: true` requires `jobTitle`, `company`, `location`, `salary` and `description`.

| Method | Endpoint | Access and purpose |
| --- | --- | --- |
| GET | `/api/portal/jobs` | Recruiter's own jobs or open listings for a seeker |
| PATCH | `/api/portal/jobs/:id` | Owner edits, publishes, closes or reopens a job |
| GET, POST | `/api/portal/resumes` | Seeker lists or uploads a PDF in multipart field `resume` |
| PATCH, DELETE | `/api/portal/resumes/:id` | Seeker renames or removes their resume |
| GET | `/api/portal/resumes/:id/pdf` | Seeker downloads their private file |
| GET | `/api/portal/jobs/:id/matches` | Seeker compares their own resumes |
| POST | `/api/portal/jobs/:id/apply` | Seeker submits `resumeId`, `name` and `email` |
| GET | `/api/portal/applications` | Seeker tracks their applications |
| GET | `/api/portal/candidates/:id/pdf` | Recruiter downloads the submitted or imported PDF |

An application is a candidate record with a job ID, applicant ID and a copy of the selected resume. A unique database index on the job and applicant prevents concurrent duplicate submissions. Candidate records without an applicant ID represent manual imports.

Pass `?jobId=...` when reading or changing an active configuration, rolling back, listing or uploading candidates, loading the leaderboard or resetting a private job. When omitted, the API uses the most recent job for compatibility.

## User

| Method | Endpoint                   | Description                   |
| ------ | -------------------------- | ----------------------------- |
| GET    | `/api/user/top-candidates` | Get top candidates            |
| DELETE | `/api/user/reset-job`      | Delete a private configuration and its imports |

## Job Configuration

| Method | Endpoint                           | Description                 |
| ------ | ---------------------------------- | --------------------------- |
| POST   | `/api/job-config/`                 | Create job configuration    |
| GET    | `/api/job-config/active`           | Get active configuration    |
| PUT    | `/api/job-config/active`           | Update active configuration |
| POST   | `/api/job-config/rollback`         | Roll back configuration     |
| POST   | `/api/job-config/parse-benchmarks` | Parse benchmark resumes     |

## Candidates

| Method | Endpoint                      | Description             |
| ------ | ----------------------------- | ----------------------- |
| POST   | `/api/candidates/upload`      | Upload and parse resume |
| GET    | `/api/candidates/`            | Get candidates          |
| GET    | `/api/candidates/:id`         | Get candidate           |
| POST   | `/api/candidates/:id/predict` | Score candidate         |
| PATCH  | `/api/candidates/:id/status`  | Update pipeline stage   |
| DELETE | `/api/candidates/:id`         | Delete candidate        |

---

# How OnBoard Works

### 1. Create a Job

The recruiter creates a job configuration by providing:

* Minimum experience
* Degree
* Field
* Required skills
* Skill importance

Alternatively, benchmark resumes can be uploaded to automatically derive the job requirements.

### 2. Upload Candidate Resumes

Candidate resumes are uploaded as PDF files.

The system extracts and structures the candidate's information using PDF parsing and Gemini.

### 3. Generate Candidate Embeddings

When Gemini is configured, candidate skills are converted into semantic embeddings.

### 4. Match Against Job Requirements

The app checks for exact skill matches and uses cosine similarity when both sets of embeddings are available.

### 5. Calculate Candidate Score

The score combines experience, skills, education and any custom components according to their relative weights.

### 6. Generate Explanation

Recruiters can review matched and missing skills, custom components and supporting resume evidence.

### 7. Review Candidates

Recruiters can:

* View candidate scores
* Review evidence
* Change pipeline stages
* Compare candidates
* View the leaderboard

### 8. Tune the Job Configuration

Recruiters set the weights directly.

Previous configurations can be restored using rollback.

---

# Security

OnBoard implements:

* JWT authentication
* bcrypt password hashing
* Protected API routes
* Authentication middleware
* Backend validation
* Duplicate candidate detection

Multer buffers uploads in memory. MongoDB stores the original PDFs for private downloads. Access to a recruiter's submitted copy does not grant access to the applicant's resume library.

---

# Environment Variables

| Variable         | Description               |
| ---------------- | ------------------------- |
| `PORT`           | Backend server port       |
| `MONGO_URI`      | MongoDB connection string |
| `JWT_SECRET`     | JWT signing secret        |
| `GEMINI_API_KEY` | Optional server-wide Gemini API key |
| `GEMINI_MODEL` | Optional parsing model, defaults to `gemini-3.5-flash-lite` |
| `GEMINI_EMBEDDING_MODEL` | Optional embedding model, defaults to `gemini-embedding-2` |

---

# Example Candidate Evaluation

```text
Candidate: John Doe

Overall Match: 86%

Experience     90%
Skills         84%
Education      85%

Matched Skills
✓ React
✓ Node.js
✓ MongoDB
✓ REST APIs

Missing Skills
✗ Kubernetes

Pipeline Stage
Screening
```

---

# Future Improvements

* Support additional resume formats
* Improve job-description extraction
* Add more advanced recruiter analytics
* Improve candidate comparison
* Expand semantic matching capabilities
* Add additional AI-based recruitment features

---

# License

This project is developed for educational and portfolio purposes.
