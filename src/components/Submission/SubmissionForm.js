import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  TextField,
  Typography,
  Paper,
  Grid,
  CircularProgress,
  Alert,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import { submitPredictions, watchMyResults, watchMyPending } from '../../services/firebase';
import { useAuth } from '../../contexts/AuthContext';

// Midnight ET, Dec 19 2026. The database rules enforce the same cutoff.
const CLOSES_AT = 1797656400000;

const MAX_BYTES = 900 * 1024;
const REQUIRED_COLUMNS = ['superclass_index', 'subclass_index'];

// Quick checks so obvious mistakes are caught before upload. The grader
// does the full check (row count, image names) against the hidden labels.
const checkCsv = (text) => {
  const header = text.split(/\r?\n/, 1)[0].split(',').map((c) => c.trim());
  const missing = REQUIRED_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) {
    return `Missing column(s): ${missing.join(', ')}. Expected: image, superclass_index, subclass_index`;
  }
  return '';
};

const SubmissionForm = () => {
  const { isAdmin, currentUser } = useAuth();

  const [teamName, setTeamName] = useState('');
  const [modelName, setModelName] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [results, setResults] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (!currentUser) return undefined;
    const stopResults = watchMyResults(currentUser.uid, setResults);
    const stopPending = watchMyPending(currentUser.uid, setPendingCount);
    return () => {
      stopResults();
      stopPending();
    };
  }, [currentUser]);

  const isReservedName = teamName.trim().toLowerCase() === 'baseline' && !isAdmin;

  const handleFileChange = (event) => {
    const selected = event.target.files[0];
    event.target.value = '';
    setError('');
    if (!selected) return;
    if (!selected.name.toLowerCase().endsWith('.csv')) {
      setError('Please choose a .csv file');
      setFile(null);
    } else if (selected.size > MAX_BYTES) {
      setError('That file is larger than 900 KB; a predictions file should be much smaller');
      setFile(null);
    } else {
      setFile(selected);
    }
  };

  const handleSubmit = async (event) => {
    if (Date.now() >= CLOSES_AT) {
      event.preventDefault();
      setError('The leaderboard is closed. Submissions ended at 12:00am ET on Dec 19.');
      return;
    }
    event.preventDefault();
    if (!teamName.trim() || !modelName.trim() || !description.trim() || !file) {
      setError('Please fill out all fields and choose a CSV file');
      return;
    }
    if (isReservedName) {
      setError('The team name "Baseline" is reserved for course staff');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const csv = await file.text();
      const problem = checkCsv(csv);
      if (problem) {
        setError(problem);
        return;
      }
      await submitPredictions({
        teamName: teamName.trim(),
        modelName: modelName.trim(),
        description: description.trim(),
        csv,
      });
      setModelName('');
      setDescription('');
      setFile(null);
      setSuccess(true);
    } catch (err) {
      console.error('Error submitting:', err);
      setError(
        err.code === 'PERMISSION_DENIED'
          ? 'The upload was refused. Check that you are signed in with your Columbia or Barnard account.'
          : err.message || 'Something went wrong'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Paper elevation={2} sx={{ p: 4, maxWidth: 900, mx: 'auto' }}>
      <Typography variant="h5" component="h2" gutterBottom align="center">
        Submit Your Model
      </Typography>
      <Typography variant="body2" color="text.secondary" align="center">
        {Date.now() >= CLOSES_AT && (
          <Alert severity="warning" sx={{ my: 2 }}>The leaderboard is closed. Submissions ended at 12:00am ET on Dec 19; scores already submitted stay on the Leaderboard tab.</Alert>
        )}
        Upload a CSV with columns <code>image,superclass_index,subclass_index</code>, one row per
        test image. Each file is graded within a few minutes; the status appears below and scores go on the Leaderboard tab. Each team gets 10 graded submissions in total, so use the same team name every time.
      </Typography>

      <Box component="form" onSubmit={handleSubmit} noValidate sx={{ mt: 3 }}>
        <Grid container spacing={3}>
          <Grid item xs={12} sm={6}>
            <TextField
              required
              fullWidth
              label="Team Name"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              disabled={loading}
              error={isReservedName}
              helperText={isReservedName ? 'Reserved team name' : ''}
              inputProps={{ maxLength: 60 }}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              required
              fullWidth
              label="Model Name"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              disabled={loading}
              inputProps={{ maxLength: 80 }}
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              required
              fullWidth
              label="Model Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              multiline
              rows={3}
              disabled={loading}
              inputProps={{ maxLength: 1000 }}
            />
          </Grid>
          <Grid item xs={12}>
            <Box sx={{ border: '1px dashed', borderColor: 'grey.400', borderRadius: 1, p: 3, textAlign: 'center' }}>
              <input
                accept=".csv"
                id="contained-button-file"
                type="file"
                style={{ display: 'none' }}
                onChange={handleFileChange}
                disabled={loading}
              />
              <label htmlFor="contained-button-file">
                <Button variant="outlined" component="span" startIcon={<CloudUploadIcon />} disabled={loading}>
                  Choose CSV File
                </Button>
              </label>
              {file && (
                <Typography variant="body2" sx={{ mt: 2 }}>
                  Selected file: {file.name}
                </Typography>
              )}
            </Box>
          </Grid>

          {error && (
            <Grid item xs={12}>
              <Alert severity="error">{error}</Alert>
            </Grid>
          )}

          <Grid item xs={12} sx={{ mt: 2, textAlign: 'center' }}>
            <Button type="submit" variant="contained" size="large" disabled={loading} sx={{ minWidth: 200 }}>
              {loading ? <CircularProgress size={24} /> : 'Submit Model'}
            </Button>
          </Grid>
        </Grid>
      </Box>

      <Box sx={{ mt: 5 }}>
        <Typography variant="h6" gutterBottom>
          Your submissions
        </Typography>
        {pendingCount > 0 && (
          <Alert severity="info" sx={{ mb: 2 }}>
            {pendingCount} submission{pendingCount > 1 ? 's' : ''} waiting to be checked. This usually takes 5–15 minutes;
            this page updates on its own.
          </Alert>
        )}
        {results.length === 0 && pendingCount === 0 && (
          <Typography variant="body2" color="text.secondary">
            No submissions yet.
          </Typography>
        )}
        {results.length > 0 && (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Submitted</TableCell>
                <TableCell>Team / model</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {results.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.submittedAt ? new Date(r.submittedAt).toLocaleString() : ''}</TableCell>
                  <TableCell>
                    {r.teamName} / {r.modelName}
                  </TableCell>
                  <TableCell sx={{ color: r.state === 'graded' ? 'success.main' : 'error.main' }}>
                    {r.state === 'graded' ? 'Graded ✓ (see Leaderboard)' : `Rejected: ${r.error}`}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Box>

      <Snackbar open={success} autoHideDuration={8000} onClose={() => setSuccess(false)}>
        <Alert onClose={() => setSuccess(false)} severity="success" sx={{ width: '100%' }}>
          Submitted! Its status will appear under "Your submissions" within about 15 minutes.
        </Alert>
      </Snackbar>
    </Paper>
  );
};

export default SubmissionForm;
