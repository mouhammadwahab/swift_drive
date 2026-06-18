# FYP: Car Damage Detection System

## Overview
This is a car damage assessment system using YOLO11 trained on CARDD dataset.

## Current Flow
- User uploads pre-accident image
- User uploads post-accident image  
- YOLO11 detects damage regions

## What needs to be added
- Car identity verification: confirm both images show the same car
  (match by: license plate, color, make/model, body shape)
- If cars don't match → reject with reason
- If cars match → proceed to damage comparison
- Use Claude claude-sonnet-4-6 vision API for identity check

## Stack
[your stack here: Flask/FastAPI/Node, etc.]

## Path to model weights
- D:\FYP\swift_drive\ai-fyp
- [Backend directory](swiftdrivebackend/backend)
