import React from 'react';
import {createRoot} from 'react-dom/client';
import './base.css';
import {ThemeGalleryExperiment} from './ThemeGalleryExperiment';

const preview = <ThemeGalleryExperiment/>;

createRoot(document.getElementById('root')!).render(
 <React.StrictMode>{preview}</React.StrictMode>
);
