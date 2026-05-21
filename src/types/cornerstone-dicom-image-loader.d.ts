// The @cornerstonejs/dicom-image-loader package ships as a UMD bundle without
// type declarations. We expose its surface as `any` and reach into it through
// runtime checks in src/lib/cornerstone/bootstrap.ts.
declare module '@cornerstonejs/dicom-image-loader';
