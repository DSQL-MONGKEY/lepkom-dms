import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getEnv } from '@/lib/env';

function makeClient(endpoint: string, forcePathStyle: boolean) {
  const env = getEnv();
  return new S3Client({
    region: env.S3_REGION,
    endpoint,
    forcePathStyle,
    // AWS SDK v3 menambahkan checksum body kosong ke presigned PUT secara default,
    // yang ditolak S3-compatible store seperti RustFS saat body sebenarnya dikirim.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY,
      secretAccessKey: env.S3_SECRET_KEY
    }
  });
}

let internalClient: S3Client | null = null;
let publicClient: S3Client | null = null;

function getInternalClient() {
  if (!internalClient) {
    const env = getEnv();
    internalClient = makeClient(env.S3_ENDPOINT, env.S3_FORCE_PATH_STYLE);
  }
  return internalClient;
}

function getPublicClient() {
  if (!publicClient) {
    const env = getEnv();
    publicClient = makeClient(env.S3_PUBLIC_ENDPOINT, env.S3_FORCE_PATH_STYLE);
  }
  return publicClient;
}

const globalForStorage = globalThis as unknown as {
  bucketReady?: Promise<void>;
};

export function ensureBucketReady(): Promise<void> {
  if (!globalForStorage.bucketReady) {
    globalForStorage.bucketReady = (async () => {
      const env = getEnv();
      const client = getInternalClient();
      try {
        await client.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }));
      } catch {
        await client.send(
          new CreateBucketCommand({
            Bucket: env.S3_BUCKET,
            ...(env.S3_REGION !== 'us-east-1'
              ? { CreateBucketConfiguration: { LocationConstraint: env.S3_REGION as never } }
              : {})
          })
        );
      }

      try {
        await client.send(
          new PutBucketCorsCommand({
            Bucket: env.S3_BUCKET,
            CORSConfiguration: {
              CORSRules: [
                {
                  AllowedOrigins: [new URL(env.APP_URL).origin],
                  AllowedMethods: ['PUT', 'GET', 'HEAD'],
                  AllowedHeaders: ['*'],
                  ExposeHeaders: ['ETag'],
                  MaxAgeSeconds: 3600
                }
              ]
            }
          })
        );
      } catch (error) {
        console.warn(
          '[storage] gagal mengatur CORS bucket; konfigurasikan manual bila upload browser gagal',
          error
        );
      }
    })().catch((error) => {
      globalForStorage.bucketReady = undefined;
      throw error;
    });
  }
  return globalForStorage.bucketReady;
}

export async function createPresignedPutUrl(key: string, contentType: string) {
  await ensureBucketReady();
  const env = getEnv();
  const command = new PutObjectCommand({
    Bucket: env.S3_BUCKET,
    Key: key,
    ContentType: contentType
  });
  return getSignedUrl(getPublicClient(), command, { expiresIn: 15 * 60 });
}

export async function createPresignedGetUrl(
  key: string,
  options?: { filename?: string; inline?: boolean; contentType?: string; expiresIn?: number }
) {
  await ensureBucketReady();
  const env = getEnv();
  const disposition = options?.filename
    ? `${options.inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(options.filename)}`
    : undefined;
  const command = new GetObjectCommand({
    Bucket: env.S3_BUCKET,
    Key: key,
    ...(disposition ? { ResponseContentDisposition: disposition } : {}),
    ...(options?.contentType ? { ResponseContentType: options.contentType } : {})
  });
  return getSignedUrl(getPublicClient(), command, { expiresIn: options?.expiresIn ?? 300 });
}

export async function putObjectBuffer(key: string, body: Buffer, contentType: string) {
  await ensureBucketReady();
  const env = getEnv();
  await getInternalClient().send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType
    })
  );
}

export async function headObject(key: string) {
  const env = getEnv();
  return getInternalClient().send(new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
}

export async function getObjectBuffer(key: string): Promise<Buffer> {
  const env = getEnv();
  const response = await getInternalClient().send(
    new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key })
  );
  if (!response.Body) throw new Error('Object storage mengembalikan body kosong');
  const bytes = await response.Body.transformToByteArray();
  return Buffer.from(bytes);
}
