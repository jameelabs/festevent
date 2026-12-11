import { apiClient } from '../core/config/apiClient';
import { CompetitionPublication, competitionArguments } from '../types/scoring';

export const pointsService = {
  async preview(input: CompetitionPublication): Promise<any> {
    const { data, error } = await apiClient.rpc('preview_competition_points', competitionArguments(input));
    if (error) throw new Error(error.message);
    return data;
  },
  async getJudgeContext(token: string): Promise<any> {
    const { data, error } = await apiClient.rpc('get_judge_scoring_context', { p_token: token });
    if (error) throw new Error(error.message);
    return data;
  },
};
