# Locator Finder Tool

A modern web tool for QA automation engineers to find stable Playwright locators for any website.

## Features

- **Smart Locator Priority**: Automatically finds the most reliable locator (`data-testid`, `id`, `role`, `label`, etc.).
- **Stability Scoring**: Calculates a score for each locator based on its likelihood to stay stable over time.
- **Strict Mode Check**: Validates locator uniqueness.
- **Multiple Exports**: Export your locators in JSON or as a Playwright Page Object Model (POM) in TypeScript.
- **Modern UI**: Built with React, Tailwind CSS, and Framer Motion for a premium experience.

## Installation

### Prerequisites
- Node.js (v18 or higher)
- npm

### Step 1: Clone and Setup Backend
1. Navigate to the `backend` folder.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Install Playwright browsers:
   ```bash
   npx playwright install chromium
   ```

### Step 2: Setup Frontend
1. Navigate to the `frontend` folder.
2. Install dependencies:
   ```bash
   npm install
   ```

## Running the Application

### Start the Backend
From the `backend` folder:
```bash
node server.js
```
The backend will run on `http://localhost:5000`.

### Start the Frontend
From the `frontend` folder:
```bash
npm run dev
```
The frontend will be available at `http://localhost:5173`.

## Usage
1. Enter the URL of the website you want to scan in the search bar.
2. Click "Scan Now".
3. Use the filters to find specific element types (Buttons, Inputs, Links).
4. Click the clipboard icon to copy the Playwright locator.
5. Export the results using the JSON or POM buttons.
