import { DEFAULT_SEARCH_WEIGHTS, validSearchWeights } from "../search/weights.mjs";
import { DEFAULT_CONFIDENCE_SETTINGS, validConfidenceSettings } from "../answers/confidence.mjs";
import { DEFAULT_LANDING_CONFIG, validLandingConfig } from "../landing/config.mjs";
import { DEFAULT_BRANDING, validBranding } from "../branding/colors.mjs";
// Shared, framework-independent registry: safe to import from workers.
const nonNegativeInt = (x) => Number.isInteger(x) && x >= 0;
const positiveInt = (x) => Number.isInteger(x) && x > 0;
const boolean = (x) => typeof x === 'boolean';
const stringArray = (x) => Array.isArray(x) && x.every(y => typeof y === 'string');
import { validMetadataRules } from '../governance/completeness.mjs';
const metadataRules = validMetadataRules;
import { validSummaryApprovalRules } from '../governance/summaryApprovalRules.mjs';
const staleRules = (x) => x && typeof x === 'object' && nonNegativeInt(x.noUpdateDays) && nonNegativeInt(x.noViewDays);
export const SETTINGS_REGISTRY = Object.freeze({
 "search.weights": {label:"Search ranking weights",default:DEFAULT_SEARCH_WEIGHTS,validate:validSearchWeights},
 'summary.requireApproval': { label:'Require summary approval', default:false, validate:validSummaryApprovalRules },
 'metadata.requiredFields': { label:'Required metadata rules', default:[], validate:metadataRules },
 'ownership.default': { label:'Default document owner', default:'uploader', validate:x => ['uploader','department_owner'].includes(x) },
 'retention.deletedDays': { label:'Deleted document retention (days)', default:30, validate:x => x === null || (positiveInt(x) && x <= 36500) },
 'stale.rules': { label:'Stale document rules', default:{noUpdateDays:365,noViewDays:180}, validate:staleRules },
 'classification.categoryThreshold': { label:'Category classification threshold', default:Number(process.env.CLASSIFICATION_CATEGORY_THRESHOLD || 0.72), validate:x => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1 },
 'classification.taxonomyThreshold': { label:'Taxonomy auto-tag confidence threshold', default:0.78, validate:x => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1 },
 'classification.departmentThreshold': { label:'Department classification threshold', default:Number(process.env.CLASSIFICATION_DEPARTMENT_THRESHOLD || 0.78), validate:x => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1 },
 'duplicates.threshold': { label:'Duplicate similarity threshold', default:Number(process.env.CLASSIFICATION_DUPLICATE_THRESHOLD || 0.92), validate:x => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1 },
 'sharepoint.storeOriginals': { label:'Store SharePoint originals', default:false, validate:boolean },
 'sharepoint.syncIntervalMinutes': { label:'SharePoint sync interval (minutes)', default:60, validate:positiveInt },
 // EKP E11.3 (E-10): transcribe recordings that have no transcript, automatically (decided on by default, 2026-11-13).
 'media.transcription.auto': { label:'Transcribe recordings that have no transcript', default:true, validate:boolean },
 // EKP E10.1 (F1-M1): answer confidence weights (0–1 each) and band edges (0–100, medium < high).
 'answers.confidence': { label:'Answer confidence weights and bands', default:DEFAULT_CONFIDENCE_SETTINGS, validate:validConfidenceSettings },
 // EKP E1 (F1-M2): landing page and branding. Edited in their own Org Settings tabs (ownTab), not as raw JSON.
 'landing.config': { label:'Landing page', default:DEFAULT_LANDING_CONFIG, validate:validLandingConfig, ownTab:true },
 'branding': { label:'Branding', default:DEFAULT_BRANDING, validate:validBranding, ownTab:true },
});
export function validateSetting(key, value) {
 const entry=SETTINGS_REGISTRY[key];
 if (!entry) throw new Error(`Unknown governance setting: ${key}`);
 if (!entry.validate(value)) throw new Error(`Invalid value for ${key}`);
 return value;
}
