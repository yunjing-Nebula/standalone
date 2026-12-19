import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser';
import type { ConvertError } from './types';

export const XML_ATTR_PREFIX = '@_';
export const XML_TEXT_KEY = '#text';

export function parseXml(text: string): unknown {
  const validation = XMLValidator.validate(text, {
    allowBooleanAttributes: true,
  });
  if (validation !== true) {
    const err = validation.err;
    throw {
      message: err.msg,
      line: err.line,
      column: err.col,
    } satisfies ConvertError;
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: XML_ATTR_PREFIX,
    allowBooleanAttributes: true,
    parseAttributeValue: false,
    trimValues: true,
    textNodeName: XML_TEXT_KEY,
  });
  return parser.parse(text);
}

export function stringifyXml(value: unknown): string {
  const builder = new XMLBuilder({
    ignoreAttributes: false,
    attributeNamePrefix: XML_ATTR_PREFIX,
    textNodeName: XML_TEXT_KEY,
    format: true,
    indentBy: '  ',
    suppressEmptyNode: true,
    processEntities: true,
  });
  const body = builder.build(toSingleRoot(value));
  return typeof body === 'string' ? body : String(body);
}

/** XML 要求恰好一个根节点：多键对象 / 数组 / 标量统一包一层 <root> */
function toSingleRoot(value: unknown): unknown {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const keys = Object.keys(value as Record<string, unknown>);
    if (keys.length === 1) return value;
  }
  return { root: value };
}
