export interface R2Config {
  endpoint: string;
  internalEndpoint: string;
  accessKeyId: string;
  accessKeySecret: string;
  bucketName: string;
  region: string;
}

const normalizeEndpoint = (raw: string): string => {
  if (raw && !raw.startsWith('http://') && !raw.startsWith('https://')) {
    return `https://${raw}`;
  }
  return raw;
};

export const getR2Config = (): R2Config => {
  const endpoint = normalizeEndpoint(process.env.BB_ENDPOINT || '');
  const internalEndpoint = normalizeEndpoint(
    process.env.BB_INTERNAL_ENDPOINT || endpoint,
  );

  return {
    endpoint,
    internalEndpoint,
    accessKeyId: process.env.BB_ACCESS_KEY_ID || '',
    accessKeySecret: process.env.BB_SECRET_ACCESS_KEY || '',
    bucketName: process.env.BB_BUCKET_NAME || '',
    region: process.env.BB_REGION || '',
  };
};
