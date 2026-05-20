# Prostate MRI Segmentation Tool

## Overview

This is a web-based medical imaging tool designed for prostate MRI segmentation and annotation. The application provides medical professionals with tools to analyze and annotate prostate MRI exams with high precision.

## Features

- **DICOM Multi-series Handling**: Support for loading and managing multiple DICOM series and sequences
- **Annotation and Segmentation Tools**: 
  - Brush tool
  - Rectangle tool
  - Circle tool
  - Flood fill tool
  - Threshold tool
  - Watershed tool
  - Active contour tool
- **Status Tracking**: Comprehensive tracking of segmentation progress and user activities
- **Multi-user Support**: Web-based interface with user authentication and session management
- **AI Integration**: Pre-segmentation capabilities using AI models
- **Real-time Collaboration**: Support for multiple users working on the same task
- **Export Functionality**: Export annotations as JSON and NIfTI formats, and DICOM files

## Technical Architecture

### Frontend
- Next.js 16 with TypeScript
- Material UI components for the interface
- React for component-based development
- Responsive design for various screen sizes

### DICOM Handling
- Uses @cornerstonejs/dicom-image-loader for DICOM parsing
- Supports multi-frame and multi-series handling

### AI Integration
- Pre-segmentation using AI models
- Integration with external repositories for prostate MRI segmentation models
- Dialog-based model selection interface

### Collaboration
- Real-time user presence indicators
- Session management
- Activity tracking

## AI Model Integration

The tool supports integration with various prostate MRI segmentation models. Users can select from different AI models that have been trained specifically for prostate segmentation in MRI exams. The integration includes:

1. Model selection dialog with descriptions
2. Pre-segmentation process
3. Manual editing of AI-generated results
4. Approval workflow for export

## Export Capabilities

- Export annotations as JSON format for structured data
- Export annotations as NIfTI format for medical imaging compatibility
- Export original DICOM files for archiving

## Deployment

This application is designed to run on Vercel with the following requirements:
- Node.js 18.19.1 or higher
- Next.js 16
- Material UI components
- TypeScript support

## Development Setup

1. Clone the repository
2. Install dependencies with `npm install`
3. Run the development server with `npm run dev`
4. Access the application at `http://localhost:3000`

## Usage

1. Login to the application
2. Load DICOM series using the upload functionality
3. Select annotation tools from the sidebar
4. Annotate the MRI images
5. Run pre-segmentation using AI models
6. Edit AI-generated results manually
7. Export final annotations in required formats