// Export utilities for prostate MRI segmentation tool

import { Annotation } from '../types';

/**
 * Export annotations as JSON
 * @param annotations - Annotations to export
 * @param filename - Name of the file to export
 */
export function exportAnnotationsAsJSON(annotations: Annotation[], filename: string): void {
  const dataStr = JSON.stringify(annotations, null, 2);
  const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);

  const exportFileDefault = document.createElement('a');
  exportFileDefault.setAttribute('href', dataUri);
  exportFileDefault.setAttribute('download', `${filename}.json`);
  exportFileDefault.style.display = 'none';
  document.body.appendChild(exportFileDefault);
  exportFileDefault.click();
  document.body.removeChild(exportFileDefault);
}

/**
 * Export annotations as NIfTI format
 * @param annotations - Annotations to export
 * @param filename - Name of the file to export
 */
export function exportAnnotationsAsNIFTI(annotations: Annotation[], filename: string): void {
  // In a real implementation, this would convert annotations to NIfTI format
  // For now, we'll create a mock NIfTI-like structure

  const niftiData = {
    header: {
      version: '1.0',
      format: 'NIfTI-1',
      dimensions: [256, 256, 60],
      voxelSize: [1.0, 1.0, 1.0],
      createdAt: new Date().toISOString(),
    },
    annotations: annotations.map(annotation => ({
      id: annotation.id,
      seriesId: annotation.seriesId,
      tool: annotation.tool,
      points: annotation.points,
      createdAt: annotation.createdAt,
      createdBy: annotation.createdBy,
    })),
  };

  const dataStr = JSON.stringify(niftiData, null, 2);
  const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);

  const exportFileDefault = document.createElement('a');
  exportFileDefault.setAttribute('href', dataUri);
  exportFileDefault.setAttribute('download', `${filename}.nii.json`);
  exportFileDefault.style.display = 'none';
  document.body.appendChild(exportFileDefault);
  exportFileDefault.click();
  document.body.removeChild(exportFileDefault);
}

/**
 * Export DICOM files
 * @param seriesId - ID of the series to export
 * @param filename - Name of the file to export
 */
export function exportDICOMFiles(seriesId: number, filename: string): void {
  // In a real implementation, this would:
  // 1. Retrieve the DICOM series from storage
  // 2. Package it appropriately
  // 3. Create a downloadable archive

  // Mock implementation - just show an alert for now
  alert(`Exporting DICOM series ${seriesId} as ${filename}.zip`);
  // In reality, this would create a downloadable zip file with the DICOM files
}

/**
 * Export segmentation results
 * @param annotations - Annotations to export
 * @param seriesId - Series ID for context
 * @param format - Export format ('json' or 'nifti')
 */
export function exportSegmentationResults(
  annotations: Annotation[],
  seriesId: number,
  format: 'json' | 'nifti'
): void {
  const filename = `segmentation-results-series-${seriesId}`;

  if (format === 'json') {
    exportAnnotationsAsJSON(annotations, filename);
  } else if (format === 'nifti') {
    exportAnnotationsAsNIFTI(annotations, filename);
  }
}