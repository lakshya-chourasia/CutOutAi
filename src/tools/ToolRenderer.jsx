import Calculator from './Calculator';
import { calculators } from '../utils/calculators';
import TextMetrics from './TextMetrics';
import QuickText from './QuickText';
import { supportsAction } from '../utils/textActions';
import React from 'react';
import { CutOutBgRemover, CutOutPdfConverter } from './CutOutTools';
import PhotoEditorPro from './PhotoEditorPro';
import ScreenshotStudioPro from './ScreenshotStudioPro';
import PdfEditorPro from './PdfEditorPro';
import {
  ImageBatchTool,
  ImageChromaTool,
  ImageRedactTool,
  ImageTextTool,
  ImageCombineTool,
  ImageSplitterTool,
  ImageCompareTool,
  ImageGifTool,
  ImageAsciiTool,
  ImagePaletteTool,
  ImageFaviconTool,
  ImageBase64Tool,
} from './ImageTools';
import {
  PdfMergeTool,
  PdfOrganizerTool,
  PdfToImagesTool,
  ImagesToPdfTool,
  PdfToTextTool,
  PdfStampTool,
  PdfSignTool,
  PdfLayoutTool,
  PdfInspectorTool,
  TextToPdfTool,
  PdfCompressTool,
  PdfCompareTool,
  PdfCropTool,
  PdfGrayscaleTool,
  PdfBatesTool,
  PdfRedactTool,
} from './PdfTools';
import { CsvStudioTool, JsonStudioTool, StatsCalcTool, MockDataTool } from './DataTools';
import {
  DevRegexTool,
  DevDiffTool,
  DevJwtTool,
  DevEncodersTool,
  DevHashTool,
  DevIdsTool,
  DevFormattersTool,
  DevUrlTool,
  DevCronTool,
  DevSysTool,
  DevPlaygroundTool,
  DevHttpTool,
  DevCodeImgTool,
} from './DeveloperTools';
import {
  TextMarkdownTool,
  TextCleanerTool,
  TextCaseTool,
  TextExtractTool,
  TextFancyTool,
} from './TextTools';
import {
  DesignColorTool,
  DesignGradientTool,
  DesignCssTool,
  DesignA11yTool,
  DesignSvgTool,
  DesignSignatureTool,
} from './DesignTools';
import { FilesInspectorTool, FilesZipTool, FilesBatchTool, FilesDxfTool } from './FilesTools';
import {
  UtilUnitsTool,
  UtilQrTool,
  UtilTimeTool,
  UtilCalcTool,
  UtilMiscTool,
} from './UtilitiesTools';
import { BizInvoiceTool, BizCalcTool } from './BusinessTools';
import { SocialMakerTool, SocialTextTool } from './SocialTools';
import { SecPasswordTool, SecEncryptTool, SecKeysTool, SecRedactTool } from './SecurityTools';
import {
  MediaAudioTool,
  MediaToneTool,
  MediaVideoTool,
  MediaVideoEditorTool,
  MediaVideoGifTool,
  MediaCaptureTool,
} from './MediaTools';
import {
  PassportSheetTool,
  ImageUpscalerTool,
  ExifInspectorTool,
  FontInspectorTool,
  MeshGradientTool,
  ColorBlindImageSimTool,
} from './ProVisualTools';
import {
  PdfFormFillerTool,
  PdfLongImageTool,
  PdfSplitSizeTool,
  PdfBookmarksTool,
  CsvPivotTool,
  XlsxViewerTool,
  JsonPathTool,
} from './ProDocDataTools';
import {
  OpenApiViewerTool,
  GraphQlFormatterTool,
  EnvDiffTool,
  CssLayoutPlaygroundTool,
  JwtSignerTool,
  AudioVisualizerMakerTool,
  SubtitleEditorTool,
  PipRecorderTool,
  ResumeBuilderTool,
  ContractGeneratorTool,
} from './ProDevMediaBizTools';

export default function ToolRenderer({ tool, initialFile, initialText, onFileRecord, onStatus, onSendToTool }) {
  const props = {
    toolId: tool.id,
    initialFile,
    initialText,
    preset: tool.preset,
    onFileRecord,
    onStatus,
    onSendToTool,
  };

  if (Object.hasOwn(calculators, tool.id)) {
    return <>
      <Calculator key={tool.id} config={calculators[tool.id]} />
      <details style={{ marginTop: 16 }}>
        <summary>More calculations and tools</summary>
        <StandardTool tool={tool} props={props} />
      </details>
    </>;
  }

  if (supportsAction(tool.id)) {
    return <QuickText key={tool.id} id={tool.id} initialText={props.initialText} />;
  }

  return <StandardTool tool={tool} props={props} />;
}

function StandardTool({ tool, props }) {
  switch (tool.engine) {
    case 'cutout-bg': return <CutOutBgRemover {...props} />;
    case 'cutout-pdf': return <CutOutPdfConverter {...props} />;

    case 'image-editor': return <PhotoEditorPro {...props} />;
    case 'image-mockup': return <ScreenshotStudioPro {...props} />;
    case 'image-batch': return <ImageBatchTool {...props} />;
    case 'image-chroma': return <ImageChromaTool {...props} />;
    case 'image-redact': return <ImageRedactTool {...props} />;
    case 'image-text': return <ImageTextTool {...props} />;
    case 'image-combine': return <ImageCombineTool {...props} />;
    case 'image-splitter': return <ImageSplitterTool {...props} />;
    case 'image-compare': return <ImageCompareTool {...props} />;
    case 'image-gif': return <ImageGifTool {...props} />;
    case 'image-ascii': return <ImageAsciiTool {...props} />;
    case 'image-palette': return <ImagePaletteTool {...props} />;
    case 'image-favicon': return <ImageFaviconTool {...props} />;
    case 'image-base64': return <ImageBase64Tool {...props} />;
    case 'image-passport-sheet': return <PassportSheetTool {...props} />;
    case 'image-upscaler': return <ImageUpscalerTool {...props} />;
    case 'image-exif': return <ExifInspectorTool {...props} />;

    case 'pdf-editor': return <PdfEditorPro {...props} />;
    case 'pdf-merge': return <PdfMergeTool {...props} />;
    case 'pdf-organizer': return <PdfOrganizerTool {...props} />;
    case 'pdf-to-images': return <PdfToImagesTool {...props} />;
    case 'images-to-pdf': return <ImagesToPdfTool {...props} />;
    case 'pdf-to-text': return <PdfToTextTool {...props} />;
    case 'pdf-stamp': return <PdfStampTool {...props} />;
    case 'pdf-sign': return <PdfSignTool {...props} />;
    case 'pdf-layout': return <PdfLayoutTool {...props} />;
    case 'pdf-inspector': return <PdfInspectorTool {...props} />;
    case 'text-to-pdf': return <TextToPdfTool {...props} />;
    case 'pdf-compress': return <PdfCompressTool {...props} />;
    case 'pdf-compare': return <PdfCompareTool {...props} />;
    case 'pdf-crop': return <PdfCropTool {...props} />;
    case 'pdf-grayscale': return <PdfGrayscaleTool {...props} />;
    case 'pdf-bates': return <PdfBatesTool {...props} />;
    case 'pdf-redact': return <PdfRedactTool {...props} />;
    case 'pdf-form-filler': return <PdfFormFillerTool {...props} />;
    case 'pdf-long-image': return <PdfLongImageTool {...props} />;
    case 'pdf-split-size': return <PdfSplitSizeTool {...props} />;
    case 'pdf-bookmarks': return <PdfBookmarksTool {...props} />;

    case 'csv-studio': return <CsvStudioTool {...props} />;
    case 'json-studio': return <JsonStudioTool {...props} />;
    case 'stats-calc': return <StatsCalcTool {...props} />;
    case 'mock-data': return <MockDataTool {...props} />;
    case 'data-pivot': return <CsvPivotTool {...props} />;
    case 'data-xlsx': return <XlsxViewerTool {...props} />;
    case 'data-jsonpath': return <JsonPathTool {...props} />;

    case 'dev-regex': return <DevRegexTool {...props} />;
    case 'dev-diff': return <DevDiffTool {...props} />;
    case 'dev-jwt': return <DevJwtTool {...props} />;
    case 'dev-encoders': return <DevEncodersTool {...props} />;
    case 'dev-hash': return <DevHashTool {...props} />;
    case 'dev-ids': return <DevIdsTool {...props} />;
    case 'dev-formatters': return <DevFormattersTool {...props} />;
    case 'dev-url': return <DevUrlTool {...props} />;
    case 'dev-cron': return <DevCronTool {...props} />;
    case 'dev-sys': return <DevSysTool {...props} />;
    case 'dev-playground': return <DevPlaygroundTool {...props} />;
    case 'dev-http': return <DevHttpTool {...props} />;
    case 'dev-code-img': return <DevCodeImgTool {...props} />;
    case 'dev-openapi': return <OpenApiViewerTool {...props} />;
    case 'dev-graphql': return <GraphQlFormatterTool {...props} />;
    case 'dev-env-diff': return <EnvDiffTool {...props} />;
    case 'dev-css-layout': return <CssLayoutPlaygroundTool {...props} />;
    case 'dev-jwt-signer': return <JwtSignerTool {...props} />;

    case 'text-markdown': return <TextMarkdownTool {...props} />;
    case 'text-analyzer': return <TextMetrics key={tool.id} id={tool.id} initialText={props.initialText} />;
    case 'text-cleaner': return <TextCleanerTool {...props} />;
    case 'text-case': return <TextCaseTool {...props} />;
    case 'text-extract': return <TextExtractTool {...props} />;
    case 'text-fancy': return <TextFancyTool {...props} />;

    case 'design-color': return <DesignColorTool {...props} />;
    case 'design-gradient': return <DesignGradientTool {...props} />;
    case 'design-css': return <DesignCssTool {...props} />;
    case 'design-a11y': return <DesignA11yTool {...props} />;
    case 'design-svg': return <DesignSvgTool {...props} />;
    case 'design-signature': return <DesignSignatureTool {...props} />;
    case 'design-font-inspector': return <FontInspectorTool {...props} />;
    case 'design-mesh-gradient': return <MeshGradientTool {...props} />;
    case 'design-colorblind-sim': return <ColorBlindImageSimTool {...props} />;

    case 'files-inspector': return <FilesInspectorTool {...props} />;
    case 'files-zip': return <FilesZipTool {...props} />;
    case 'files-batch': return <FilesBatchTool {...props} />;
    case 'files-dxf': return <FilesDxfTool {...props} />;

    case 'util-units': return <UtilUnitsTool {...props} />;
    case 'util-qr': return <UtilQrTool {...props} />;
    case 'util-time': return <UtilTimeTool {...props} />;
    case 'util-calc': return <UtilCalcTool {...props} />;
    case 'util-misc': return <UtilMiscTool {...props} />;

    case 'biz-invoice': return <BizInvoiceTool {...props} />;
    case 'biz-calc': return <BizCalcTool {...props} />;
    case 'biz-resume': return <ResumeBuilderTool {...props} />;
    case 'biz-contract': return <ContractGeneratorTool {...props} />;

    case 'social-maker': return <SocialMakerTool {...props} />;
    case 'social-text': return <SocialTextTool {...props} />;

    case 'sec-password': return <SecPasswordTool {...props} />;
    case 'sec-encrypt': return <SecEncryptTool {...props} />;
    case 'sec-keys': return <SecKeysTool {...props} />;
    case 'sec-redact': return <SecRedactTool {...props} />;

    case 'media-audio': return <MediaAudioTool {...props} />;
    case 'media-tone': return <MediaToneTool {...props} />;
    case 'media-video': return <MediaVideoTool {...props} />;
    case 'media-video-editor': return <MediaVideoEditorTool {...props} />;
    case 'media-video-gif': return <MediaVideoGifTool {...props} />;
    case 'media-capture': return <MediaCaptureTool {...props} />;
    case 'media-visualizer': return <AudioVisualizerMakerTool {...props} />;
    case 'media-subtitles': return <SubtitleEditorTool {...props} />;
    case 'media-pip-recorder': return <PipRecorderTool {...props} />;

    default: return <div className="jk-alert-error">Tool engine "{tool.engine}" not found.</div>;
  }
}
