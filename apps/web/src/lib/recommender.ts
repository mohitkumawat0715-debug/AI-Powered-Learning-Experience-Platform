import axios from 'axios';
import {
  CourseCardItem,
  RecommendationResponse,
  RecommendedCourseItem,
  SkillGapResponse,
} from './types';

const RECOMMENDER_BASE_URL =
  process.env.NEXT_PUBLIC_RECOMMENDER_URL ?? 'http://localhost:8000';

export const recommenderClient = axios.create({
  baseURL: RECOMMENDER_BASE_URL,
  timeout: 6000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function mapRecommendedToCard(item: RecommendedCourseItem): CourseCardItem {
  return {
    id: item.courseId,
    title: item.title,
    slug: item.slug,
    price: item.price,
    level: item.level,
    category: item.category,
    skills: item.skills,
    rating: item.rating,
    enrollmentCount: item.enrollmentCount,
    reason: item.reason,
  };
}

export const recommenderApi = {
  async getForUser(
    userId: string,
    limit = 12,
  ): Promise<RecommendationResponse> {
    const { data } = await recommenderClient.get<RecommendationResponse>(
      `/recommend/for-user/${encodeURIComponent(userId)}`,
      { params: { limit } },
    );
    return data;
  },
  async getSimilar(
    courseId: string,
    limit = 8,
  ): Promise<RecommendationResponse> {
    const { data } = await recommenderClient.get<RecommendationResponse>(
      `/recommend/similar/${encodeURIComponent(courseId)}`,
      { params: { limit } },
    );
    return data;
  },
  async getSkillGap(
    userId: string,
    limit = 8,
  ): Promise<SkillGapResponse> {
    const { data } = await recommenderClient.get<SkillGapResponse>(
      `/recommend/skill-gap/${encodeURIComponent(userId)}`,
      { params: { limit } },
    );
    return data;
  },
  async getTrending(limit = 8): Promise<RecommendationResponse> {
    const { data } = await recommenderClient.get<RecommendationResponse>(
      '/recommend/trending',
      { params: { limit } },
    );
    return data;
  },
  async refresh(): Promise<{ status: string; refreshedAt: string }> {
    const { data } = await recommenderClient.post<{
      status: string;
      refreshedAt: string;
    }>('/recommend/refresh');
    return data;
  },
};
