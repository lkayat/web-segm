# Prostate MRI Segmentation Tool

A web-based medical imaging tool for prostate MRI segmentation and annotation designed for medical professionals.

## Features

- **DICOM Multi-series Handling**: Load and manage multiple DICOM series and sequences
- **Annotation Tools**: Brush, rectangle, circle, flood fill, threshold, watershed, and active contour tools
- **AI Integration**: Pre-segmentation using AI models trained for prostate MRI
- **Multi-user Collaboration**: Real-time collaboration with session management
- **Export Functionality**: Export annotations as JSON and NIfTI formats
- **Status Tracking**: Comprehensive tracking of segmentation progress

## Tech Stack

- Next.js 16 (React framework)
- TypeScript
- Material UI components
- @cornerstonejs for DICOM handling
- Socket.io for real-time collaboration
- React DnD for drag and drop functionality

## Getting Started

### Prerequisites

- Node.js 18.19.1 or higher
- npm or yarn package manager

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd web-segm
```

2. Install dependencies:
```bash
npm install
```

3. Run the development server:
```bash
npm run dev
```

4. Open your browser to [http://localhost:3000](http://localhost:3000)

## AI Model Integration

This tool supports integration with various prostate MRI segmentation models:

1. **Model Repositories**:
   - [3D Prostate Segmentation](https://github.com/amanbasu/3d-prostate-segmentation)
   - [MRI Prostate](https://github.com/AIEMMU/MRI_Prostate)
   - [Prostate MRI Segmentation](https://github.com/sulaimanvesal/ProstateMRISegmentation)

2. **Usage**:
   - When running pre-segmentation, users can select from available models
   - AI-generated results can be manually edited before approval
   - Final results can be exported in JSON or NIfTI format

## Export Functionality

- **JSON Export**: Structured data export for analysis and integration
- **NIfTI Export**: Medical imaging format compatible with research tools
- **DICOM Export**: Original DICOM files for archiving

## Deployment

This application is designed to run on Vercel. For deployment:

1. Push code to your Vercel-linked repository
2. Vercel will automatically build and deploy the application
3. The application will be accessible via your Vercel domain

## Contributing

Contributions are welcome! Please follow the project's code style and submit pull requests for review.

## License

This project is licensed under the MIT License - see the LICENSE file for details.