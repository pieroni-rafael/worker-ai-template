// Format anamnesis data for context
export function formatAnamnesisForContext(anamnesis) {
	if (!anamnesis) {
		return '';
	}

	// For incomplete anamnesis, show current progress
	if (!anamnesis.completed) {
		let context = "\n# Anamnesis Progress\n\n";
		const fields = [
			'personalInfo',
			'familyHistory', 
			'relationshipHistory',
			'professionalHistory',
			'mentalHealthHistory',
			'traumaHistory',
			'coreBeliefs',
			'therapyGoals'
		];
		
		fields.forEach(field => {
			if (anamnesis[field]) {
				context += `✓ ${field}: ${anamnesis[field]}\n`;
			} else {
				context += `✗ ${field}: Not collected yet\n`;
			}
		});
		
		return context;
	}

	// For completed anamnesis, format nicely
	let context = "\n# User's Complete Anamnesis\n\n";

	// All fields are now simple strings
	if (anamnesis.personalInfo) {
		context += '## Personal Information\n';
		context += `${anamnesis.personalInfo}\n\n`;
	}

	if (anamnesis.familyHistory) {
		context += '## Family History\n';
		context += `${anamnesis.familyHistory}\n\n`;
	}

	if (anamnesis.relationshipHistory) {
		context += '## Relationship History\n';
		context += `${anamnesis.relationshipHistory}\n\n`;
	}

	if (anamnesis.professionalHistory) {
		context += '## Professional History\n';
		context += `${anamnesis.professionalHistory}\n\n`;
	}

	if (anamnesis.mentalHealthHistory) {
		context += '## Mental Health History\n';
		context += `${anamnesis.mentalHealthHistory}\n\n`;
	}

	if (anamnesis.traumaHistory) {
		context += '## Trauma History\n';
		context += `${anamnesis.traumaHistory}\n\n`;
	}

	if (anamnesis.coreBeliefs) {
		context += '## Core Beliefs\n';
		context += `${anamnesis.coreBeliefs}\n\n`;
	}

	if (anamnesis.therapyGoals) {
		context += '## Therapy Goals\n';
		context += `${anamnesis.therapyGoals}\n\n`;
	}

	if (anamnesis.summary) {
		context += '## Summary\n';
		context += `${anamnesis.summary}\n`;
	}

	return context;
}