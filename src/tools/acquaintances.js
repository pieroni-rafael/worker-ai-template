import { tool } from 'ai';
import { z } from 'zod';

export function buildAcquaintanceTools(agent) {
	const saveAcquaintance = tool({
		description: 'Save or update information about a person mentioned by the user (family, friends, colleagues, etc.)',
		inputSchema: z.object({
			name: z.string().describe('Name of the person mentioned'),
			relationship: z.string().describe('Relationship to the user (e.g., pai, mãe, irmão, amigo, chefe, ex-namorado, etc.)'),
			notes: z.string().describe('Summary of what the user said about this person in this conversation'),
		}),
		execute: async ({ name, relationship, notes }) => {
			try {
				// Helper function to normalize names (remove accents, lowercase, trim)
				const normalizeName = (str) => {
					return str
						.toLowerCase()
						.normalize('NFD')
						.replace(/[\u0300-\u036f]/g, '') // Remove accents
						.trim()
						.replace(/\s+/g, ' '); // Normalize spaces
				};

				// Helper function to normalize relationships and handle synonyms
				const normalizeRelationship = (rel) => {
					const normalized = rel
						.toLowerCase()
						.normalize('NFD')
						.replace(/[\u0300-\u036f]/g, '')
						.trim();

					// Map synonyms to standard terms
					const synonymMap = {
						pai: 'pai',
						father: 'pai',
						dad: 'pai',
						papai: 'pai',
						mãe: 'mae',
						mae: 'mae',
						mother: 'mae',
						mom: 'mae',
						mamae: 'mae',
						sócio: 'socio',
						socio: 'socio',
						parceiro: 'socio',
						partner: 'socio',
						'business partner': 'socio',
						chefe: 'chefe',
						boss: 'chefe',
						gestor: 'chefe',
						supervisor: 'chefe',
						amigo: 'amigo',
						friend: 'amigo',
						amiga: 'amigo',
						namorado: 'namorado',
						namorada: 'namorado',
						boyfriend: 'namorado',
						girlfriend: 'namorado',
						'ex-namorado': 'ex-namorado',
						'ex-namorada': 'ex-namorado',
						ex: 'ex-namorado',
						irmão: 'irmao',
						irmao: 'irmao',
						irma: 'irmao',
						irmã: 'irmao',
						brother: 'irmao',
						sister: 'irmao',
					};

					return synonymMap[normalized] || normalized;
				};

				// Create acquaintances table if it doesn't exist
				await agent.sql`
					CREATE TABLE IF NOT EXISTS acquaintances (
						id INTEGER PRIMARY KEY AUTOINCREMENT,
						name TEXT NOT NULL,
						normalized_name TEXT NOT NULL,
						relationship TEXT NOT NULL,
						normalized_relationship TEXT NOT NULL,
						notes TEXT NOT NULL,
						first_mentioned INTEGER NOT NULL,
						last_updated INTEGER NOT NULL,
						UNIQUE(normalized_name, normalized_relationship)
					)
				`;

				const now = Date.now();
				const normalizedName = normalizeName(name);
				const normalizedRelationship = normalizeRelationship(relationship);

				// Check if person already exists (by normalized name + relationship)
				const existing = await agent.sql`
					SELECT * FROM acquaintances
					WHERE normalized_name = ${normalizedName}
					AND normalized_relationship = ${normalizedRelationship}
				`;

				if (existing.length > 0) {
					// Update existing person - append new notes with timestamp
					const existingPerson = existing[0];
					const dateStr = new Date().toLocaleDateString('pt-BR');
					const updatedNotes = `${existingPerson.notes}\n\n[${dateStr}] ${notes}`;

					await agent.sql`
						UPDATE acquaintances
						SET notes = ${updatedNotes},
							name = ${name},
							relationship = ${relationship},
							last_updated = ${now}
						WHERE id = ${existingPerson.id}
					`;

					return {
						success: true,
						message: `Informações sobre ${name} atualizadas (${relationship}).`,
						action: 'updated',
						personId: existingPerson.id,
					};
				} else {
					// Before creating, check for similar names to suggest possible matches
					const similarNames = await agent.sql`
						SELECT name, relationship, normalized_name, normalized_relationship
						FROM acquaintances
						WHERE normalized_name = ${normalizedName}
						AND normalized_relationship != ${normalizedRelationship}
						LIMIT 3
					`;

					// Insert new person
					const result = await agent.sql`
						INSERT INTO acquaintances (name, normalized_name, relationship, normalized_relationship, notes, first_mentioned, last_updated)
						VALUES (${name}, ${normalizedName}, ${relationship}, ${normalizedRelationship}, ${notes}, ${now}, ${now})
						RETURNING id
					`;

					let message = `${name} adicionado(a) como ${relationship}.`;
					if (similarNames.length > 0) {
						const similar = similarNames.map((p) => `${p.name} (${p.relationship})`).join(', ');
						message += ` Nota: Existe(m) pessoa(s) com nome similar: ${similar}`;
					}

					return {
						success: true,
						message,
						action: 'created',
						personId: result[0]?.id,
						similarNames: similarNames.length > 0 ? similarNames : undefined,
					};
				}
			} catch (error) {
				console.error('Failed to save acquaintance:', error);
				return {
					success: false,
					error: error.message,
					message: 'Erro ao salvar informações da pessoa.',
				};
			}
		},
	});

	const getKnownPeople = tool({
		description: 'Recupera informações sobre pessoas conhecidas mencionadas anteriormente para fornecer contexto nas conversas.',
		inputSchema: z.object({
			limit: z.number().default(10).describe('Número máximo de pessoas para retornar'),
			relationship: z.string().optional().describe('Filtrar por tipo de relacionamento (opcional)'),
		}),
		execute: async ({ limit = 10, relationship = null }) => {
			try {
				let query;
				if (relationship) {
					// Normalize relationship for search
					const normalizedRel = relationship
						.toLowerCase()
						.normalize('NFD')
						.replace(/[\u0300-\u036f]/g, '')
						.trim();

					query = await agent.sql`
						SELECT * FROM acquaintances
						WHERE normalized_relationship = ${normalizedRel}
						ORDER BY last_updated DESC
						LIMIT ${limit}
					`;
				} else {
					query = await agent.sql`
						SELECT * FROM acquaintances
						ORDER BY last_updated DESC
						LIMIT ${limit}
					`;
				}

				const people = query.map((person) => ({
					id: person.id,
					name: person.name,
					relationship: person.relationship,
					notes: person.notes,
					firstMentioned: new Date(person.first_mentioned).toLocaleDateString('pt-BR'),
					lastUpdated: new Date(person.last_updated).toLocaleDateString('pt-BR'),
				}));

				return {
					success: true,
					people,
					count: people.length,
				};
			} catch (error) {
				console.error('Error getting known people:', error);
				return {
					success: false,
					error: error.message,
				};
			}
		},
	});

	const findPersonByReference = tool({
		description:
			'Busca pessoas por referências indiretas como "meu sócio", "meu pai", "minha mãe" etc. Use quando o usuário não mencionar o nome específico.',
		inputSchema: z.object({
			reference: z.string().describe('A referência mencionada pelo usuário (ex: "meu sócio", "meu pai", "minha chefe")'),
		}),
		execute: async ({ reference }) => {
			try {
				// Extract relationship from reference
				const normalizedRef = reference
					.toLowerCase()
					.normalize('NFD')
					.replace(/[\u0300-\u036f]/g, '')
					.trim()
					.replace(/^(meu|minha|o|a)\s+/, '') // Remove "meu", "minha", "o", "a"
					.replace(/\s+/g, ' ');

				// Map common references to relationship types
				const relationshipMap = {
					socio: 'socio',
					sócio: 'socio',
					parceiro: 'socio',
					pai: 'pai',
					father: 'pai',
					dad: 'pai',
					papai: 'pai',
					mae: 'mae',
					mãe: 'mae',
					mother: 'mae',
					mom: 'mae',
					mamae: 'mae',
					chefe: 'chefe',
					boss: 'chefe',
					gestor: 'chefe',
					supervisor: 'chefe',
					amigo: 'amigo',
					amiga: 'amigo',
					friend: 'amigo',
					namorado: 'namorado',
					namorada: 'namorado',
					boyfriend: 'namorado',
					girlfriend: 'namorado',
					ex: 'ex-namorado',
					'ex-namorado': 'ex-namorado',
					'ex-namorada': 'ex-namorado',
					irmao: 'irmao',
					irmão: 'irmao',
					irma: 'irmao',
					irmã: 'irmao',
					brother: 'irmao',
					sister: 'irmao',
				};

				const targetRelationship = relationshipMap[normalizedRef] || normalizedRef;

				// Find people with this relationship
				const results = await agent.sql`
					SELECT * FROM acquaintances
					WHERE normalized_relationship = ${targetRelationship}
					ORDER BY last_updated DESC
				`;

				if (results.length === 0) {
					return {
						success: false,
						message: `Não encontrei nenhuma pessoa cadastrada como "${reference}".`,
						suggestions: `Você pode usar saveAcquaintance para cadastrar essa pessoa primeiro.`,
					};
				}

				const people = results.map((person) => ({
					id: person.id,
					name: person.name,
					relationship: person.relationship,
					notes: person.notes,
					firstMentioned: new Date(person.first_mentioned).toLocaleDateString('pt-BR'),
					lastUpdated: new Date(person.last_updated).toLocaleDateString('pt-BR'),
				}));

				return {
					success: true,
					reference,
					targetRelationship,
					people,
					count: people.length,
					message:
						results.length === 1
							? `Encontrei ${results[0].name} como seu(sua) ${results[0].relationship}.`
							: `Encontrei ${results.length} pessoas como ${reference}.`,
				};
			} catch (error) {
				console.error('Error finding person by reference:', error);
				return {
					success: false,
					error: error.message,
				};
			}
		},
	});

	return {
		saveAcquaintance,
		getKnownPeople,
		findPersonByReference,
	};
}
