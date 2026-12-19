export type Format =
  | 'json'
  | 'yaml'
  | 'xml'
  | 'csv'
  | 'toml'
  | 'json5'
  | 'ini'
  | 'properties'
  | 'query';

export interface ConvertError {
  message: string;
  line?: number;
  column?: number;
  position?: number;
}

export interface ConvertResult {
  ok: boolean;
  output?: string;
  error?: ConvertError;
}
