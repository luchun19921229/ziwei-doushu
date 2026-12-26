import { NextResponse } from 'next/server';
import { generateChart } from '@/lib/ziwei/algorithm';
import type { BirthInfo } from '@/lib/ziwei/types';

export async function POST(request: Request) {
  const info: BirthInfo | null = await request.json().catch(() => null);
  const invalid = () => NextResponse.json({ error: '请检查出生日期、时辰和性别' }, { status: 400 });
  if (!info) return invalid();

  const { year, month, day, hour, gender, name, province, city, longitude } = info;
  if (![year, month, day, hour].every(Number.isInteger) ||
      year < 1900 || year > new Date().getFullYear() ||
      month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate() ||
      hour < 0 || hour > 11 || (gender !== 'male' && gender !== 'female') ||
      [name, province, city].some(value => value !== undefined && typeof value !== 'string') ||
      (longitude !== undefined && !Number.isFinite(longitude))) return invalid();

  try {
    return NextResponse.json(generateChart({ year, month, day, hour, gender, name, province, city, longitude }));
  } catch {
    return NextResponse.json({ error: '命盘生成失败，请稍后重试' }, { status: 500 });
  }
}
