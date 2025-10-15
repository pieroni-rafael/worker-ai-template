import { tool } from 'ai';
import { z } from 'zod';
import { updateDoc, setDoc } from '../firestore.js';
import { checkAndGetAnamnesis, saveAnamnesisToSQL } from '../functions/anamnesisSQL.js';

export function buildAnamnesisTools(agent) {
	const userId = agent.name;
	const env = agent.env;

	const saveAnamnesisData = tool({
		description:
			'Save anamnesis data progressively as you collect information from the user. If you receive a validation error, read the error details and try again with the correct format.',
		inputSchema: z.object({
			personalInfo: z.string().optional(),
			familyHistory: z.string().optional(),
			relationshipHistory: z.string().optional(),
			professionalHistory: z.string().optional(),
			mentalHealthHistory: z.string().optional(),
			traumaHistory: z.string().optional(),
			coreBeliefs: z.string().optional(),
			therapyGoals: z.string().optional(),
			additionalNotes: z.string().optional(),
		}),
		execute: async (data) => {
			console.log('🔧 saveAnamnesisData called with:', data);
			try {
				// Try to get existing anamnesis for this user
				const { exists, data: existingDoc } = await checkAndGetAnamnesis(agent, env);

				let anamnesisDoc;
				if (exists && existingDoc) {
					// Clean existing doc from metadata fields
					const { _id, _path, _createTime, _updateTime, id, ...cleanExistingData } = existingDoc;

					// Merge with existing data
					const mergedData = {
						...cleanExistingData,
						...data,
						updatedAt: Date.now(),
					};
					// Use updateDoc for existing document
					await updateDoc(`anamnesis`, userId, mergedData, env);
					anamnesisDoc = { ...mergedData, id: userId };
				} else {
					// Create new document with userId as the document ID
					anamnesisDoc = {
						userId,
						...data,
						completed: false,
						createdAt: Date.now(),
						updatedAt: Date.now(),
					};
					// Use userId as document ID to avoid duplicates
					await setDoc(`anamnesis`, userId, anamnesisDoc, env);
					anamnesisDoc.id = userId;
				}

				const result = {
					success: true,
					message: 'Dados da anamnese salvos. Continuando a coleta...',
					anamnesisId: anamnesisDoc.id || userId,
				};
				console.log('🔧 saveAnamnesisData returning:', result);
				return result;
			} catch (error) {
				console.error('Failed to save anamnesis data:', error);
				return {
					success: false,
					error: error.message,
					message: 'Erro ao salvar os dados. Continuando sem salvar.',
				};
			}
		},
	});

	const markAnamnesisComplete = tool({
		description: 'Mark the anamnesis as complete when you have collected all necessary information',
		inputSchema: z.object({
			summary: z.string().describe('Brief summary of the completed anamnesis and main findings'),
		}),
		execute: async ({ summary }) => {
			try {
				// Get existing anamnesis for this user
				const { exists, data: existingDoc } = await checkAndGetAnamnesis(agent, env);

				if (!exists || !existingDoc) {
					return {
						success: false,
						message: 'Erro: Nenhuma anamnese encontrada para completar.',
					};
				}

				// Clean existing doc from metadata fields
				const { _id, _path, _createTime, _updateTime, id, ...cleanExistingData } = existingDoc;

				// Mark as complete
				const completedData = {
					...cleanExistingData,
					completed: true,
					completedAt: Date.now(),
					summary,
				};

				await updateDoc(`anamnesis`, userId, completedData, env);

				// Save to agent SQL as well
				await saveAnamnesisToSQL(agent, completedData);

				return {
					success: true,
					message:
						'✅ Anamnese FINALIZADA COM SUCESSO! O documento foi marcado como completo no banco de dados.\n\n🌟 **Próximo Passo: Sessões Terapêuticas**\n\nAgora que sua anamnese está completa, precisamos estabelecer uma rotina de sessões terapêuticas semanais de 30 a 60 minutos.\n\nEssas sessões serão como consultas com um terapeuta humano - estruturadas, focadas, e com tempo definido. Ao final, gerarei um resumo da sessão para acompanharmos seu progresso.\n\n**Opções:**\n1. Começar nossa primeira sessão agora\n2. Agendar para outro horário\n\nAlém disso, estarei sempre disponível para conversas casuais fora das sessões, e ocasionalmente enviarei mensagens perguntando como você está.\n\nO que prefere?',
					completed: true,
					completedAt: completedData.completedAt,
					readyForTherapy: true,
				};
			} catch (error) {
				console.error('Failed to complete anamnesis:', error);
				return {
					success: false,
					error: error.message,
					message: 'Erro ao finalizar a anamnese. Tentarei novamente.',
				};
			}
		},
	});

	const checkAnamnesisStatus = tool({
		description: 'Check the current anamnesis status and identify missing required information',
		inputSchema: z.object({}),
		execute: async () => {
			console.log('🔧 checkAnamnesisStatus called');
			try {
				// Get existing anamnesis for this user
				const { exists, data: existingDoc } = await checkAndGetAnamnesis(agent, env);

				if (!exists || !existingDoc) {
					const result = {
						status: 'not_started',
						currentStep: 'personalInfo',
						missingSteps: ['personalInfo'],
						nextAction: 'Start collecting personal information',
						completionPercentage: 0,
					};
					console.log('🔧 checkAnamnesisStatus returning (not_started):', result);
					return result;
				}

				// Define required steps (each step is now a single string)
				const requiredSteps = [
					'personalInfo',
					'familyHistory',
					'relationshipHistory',
					'professionalHistory',
					'mentalHealthHistory',
					'traumaHistory',
					'coreBeliefs',
					'therapyGoals',
				];

				let completedSteps = [];
				let currentStep = null;
				let missingSteps = [];
				let totalSteps = requiredSteps.length;
				let completedCount = 0;

				// Check each step
				for (const stepName of requiredSteps) {
					const stepValue = existingDoc[stepName];

					// Step is completed if it has ANY non-empty string value
					// Including "Not identified", "Prefers not to share" etc - these are VALID responses!
					const isCompleted = stepValue && typeof stepValue === 'string' && stepValue.trim() !== '';

					if (isCompleted) {
						completedSteps.push(stepName);
						completedCount++;
					} else {
						if (!currentStep) {
							currentStep = stepName;
						}
						missingSteps.push(stepName);
					}
				}

				const completionPercentage = Math.round((completedCount / totalSteps) * 100);

				// Debug log to help diagnose issues
				console.log('Anamnesis Status Check:', {
					completedSteps,
					totalSteps,
					completionPercentage,
					currentStep,
					missingSteps,
				});

				// If all steps completed
				if (completedSteps.length === totalSteps) {
					const result = {
						status: 'ready_to_complete',
						currentStep: 'completion',
						missingSteps: [],
						nextAction: 'Use markAnamnesisComplete to finalize the anamnesis',
						completionPercentage: 100,
						completedSteps,
					};
					console.log('🔧 checkAnamnesisStatus returning (ready):', result);
					return result;
				}

				const result = {
					status: 'in_progress',
					currentStep,
					missingSteps,
					nextAction: `Focus on collecting: ${currentStep}`,
					completionPercentage,
					completedSteps,
				};
				console.log('🔧 checkAnamnesisStatus returning:', result);
				return result;
			} catch (error) {
				console.error('Failed to check anamnesis status:', error);
				return {
					status: 'error',
					currentStep: 'personalInfo',
					missingFields: [],
					nextAction: 'Start from personal information',
					completionPercentage: 0,
				};
			}
		},
	});

	const saveAnamnesisToAgent = tool({
		description: 'Save completed anamnesis data directly to agent SQL (called from frontend after completion)',
		inputSchema: z.object({
			anamnesisData: z.object({
				personalInfo: z.string().optional(),
				familyHistory: z.string().optional(),
				relationshipHistory: z.string().optional(),
				professionalHistory: z.string().optional(),
				mentalHealthHistory: z.string().optional(),
				traumaHistory: z.string().optional(),
				coreBeliefs: z.string().optional(),
				therapyGoals: z.string().optional(),
				additionalNotes: z.string().optional(),
				summary: z.string().optional(),
				completed: z.boolean(),
				completedAt: z.number().optional(),
				createdAt: z.number().optional(),
				updatedAt: z.number().optional(),
			}),
		}),
		execute: async ({ anamnesisData }) => {
			try {
				// Save anamnesis directly to agent SQL
				await saveAnamnesisToSQL(agent, anamnesisData);

				return {
					success: true,
					message: 'Anamnese salva no agente com sucesso!',
				};
			} catch (error) {
				console.error('Failed to save anamnesis to agent:', error);
				return {
					success: false,
					error: error.message,
					message: 'Erro ao salvar anamnese no agente.',
				};
			}
		},
	});

	return {
		saveAnamnesisData,
		markAnamnesisComplete,
		checkAnamnesisStatus,
		saveAnamnesisToAgent,
	};
}
