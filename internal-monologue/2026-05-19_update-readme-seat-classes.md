# README Update - Seat Class Feature Documentation

**Date:** 2026-05-19
**Task:** Update the README to document the new seat class feature

## User Prompt
"Update the readme"

## Context
The project recently implemented a multi-class seating system with three tiers:
- Economy (base price)
- Business (1.5x base price)
- Galaxium (2.5x base price)

## Changes Made

### 1. Updated Features Section
- Added "Multi-Class Seating" as a key feature
- Updated "Real-Time Updates" to mention per-seat-class availability

### 2. Enhanced User Guide
- Added detailed seat class selection step in booking flow
- Documented all three seat classes with descriptions and pricing multipliers
- Added new "Seat Class Features" subsection covering:
  - Real-time availability per class
  - Dynamic pricing tiers
  - Low seat warnings
  - Class-specific visual styling
- Updated demo data description to mention multi-class seating

## Technical Details
The implementation includes:
- Backend: SQLAlchemy models with separate columns for each class (economy_*, business_*, galaxium_*)
- Frontend: React components for seat class selection with visual indicators
- API: Updated booking endpoints to accept seat_class parameter

## Files Modified
- README.md (main project documentation)

## Result
The README now accurately reflects the current feature set, providing users with clear guidance on how to use the seat class selection system during booking.